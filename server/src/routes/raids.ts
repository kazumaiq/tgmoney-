import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticateRequest } from '../middleware/auth.js';
import {
  ATTACK_ENERGY_COST,
  buildRaidInviteLink,
  calculatePlayerStats,
  computeLevelUp,
  generateInviteCode,
  grantCardToUser,
  rollBossDropCard,
} from '../services/game.js';
import {
  serializeBoss,
  serializeCard,
  serializeRaid,
  serializeUser,
  serializeUserCard,
} from '../lib/serialize.js';
import { cacheRaidState, updateClanLeaderboardCache } from '../lib/redis.js';
import { sendRaidAllyNotification } from '../bot/bot.js';

const raidInclude = {
  boss: true,
  creator: {
    select: { id: true, username: true, firstName: true, vipUntil: true },
  },
  participants: {
    include: {
      user: {
        select: {
          id: true,
          telegramId: true,
          username: true,
          firstName: true,
          level: true,
          vipUntil: true,
        },
      },
    },
  },
} as const;

export async function raidRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/raids/current', { preHandler: authenticateRequest }, async (request) => {
    const user = request.currentUser;
    const now = new Date();

    // Expire any stale raids the user participates in
    await prisma.activeRaid.updateMany({
      where: {
        status: 'ACTIVE',
        expiresAt: { lte: now },
        participants: { some: { userId: user.id } },
      },
      data: { status: 'EXPIRED' },
    });

    const activeRaid = await prisma.activeRaid.findFirst({
      where: {
        status: 'ACTIVE',
        expiresAt: { gt: now },
        participants: { some: { userId: user.id } },
      },
      include: raidInclude,
      orderBy: { createdAt: 'desc' },
    });

    const targetBossOrder = Math.min(15, Math.max(1, user.currentBossOrder));
    const currentBoss = await prisma.boss.findUnique({
      where: { levelOrder: targetBossOrder },
    });

    const allBosses = await prisma.boss.findMany({
      orderBy: { levelOrder: 'asc' },
    });

    return {
      raid: activeRaid
        ? serializeRaid(activeRaid, user.id, buildRaidInviteLink(activeRaid.inviteCode))
        : null,
      currentBoss: currentBoss ? serializeBoss(currentBoss) : null,
      bosses: allBosses.map(serializeBoss),
    };
  });

  app.post('/api/raids/start', { preHandler: authenticateRequest }, async (request, reply) => {
    const bodySchema = z.object({
      bossOrder: z.number().int().min(1).max(15).optional(),
    });
    const parsed = bodySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Неверные параметры запуска рейда' });
    }

    const user = request.currentUser;
    const now = new Date();

    // Expire old raids created by user
    await prisma.activeRaid.updateMany({
      where: {
        creatorId: user.id,
        status: 'ACTIVE',
        expiresAt: { lte: now },
      },
      data: { status: 'EXPIRED' },
    });

    const existing = await prisma.activeRaid.findFirst({
      where: {
        creatorId: user.id,
        status: 'ACTIVE',
        expiresAt: { gt: now },
      },
      include: raidInclude,
    });

    if (existing) {
      return {
        raid: serializeRaid(existing, user.id, buildRaidInviteLink(existing.inviteCode)),
      };
    }

    const maxAllowedOrder = Math.min(15, Math.max(1, user.currentBossOrder));
    const requestedOrder = parsed.data.bossOrder
      ? Math.min(maxAllowedOrder, parsed.data.bossOrder)
      : maxAllowedOrder;

    const boss = await prisma.boss.findUnique({ where: { levelOrder: requestedOrder } });
    if (!boss) {
      return reply.code(404).send({ error: 'Босс не найден' });
    }

    let inviteCode = generateInviteCode();
    // Ensure uniqueness
    while (await prisma.activeRaid.findUnique({ where: { inviteCode } })) {
      inviteCode = generateInviteCode();
    }

    const expiresAt = new Date(now.getTime() + boss.timeLimitSec * 1000);

    const raid = await prisma.activeRaid.create({
      data: {
        inviteCode,
        bossId: boss.id,
        creatorId: user.id,
        currentHp: boss.maxHp,
        maxHp: boss.maxHp,
        expiresAt,
        status: 'ACTIVE',
        participants: {
          create: {
            userId: user.id,
            damageDealt: 0n,
            hitsCount: 0,
            freeAllyStrikeUsed: true, // Creator doesn't get ally strike on own raid
          },
        },
      },
      include: raidInclude,
    });

    const serialized = serializeRaid(raid, user.id, buildRaidInviteLink(raid.inviteCode));
    await cacheRaidState(raid.id, { currentHp: serialized.currentHp, status: raid.status }, boss.timeLimitSec);

    return { raid: serialized };
  });

  app.post('/api/raids/join', { preHandler: authenticateRequest }, async (request, reply) => {
    const bodySchema = z.object({
      startParam: z.string().min(4).max(64).optional(),
      inviteCode: z.string().min(4).max(32).optional(),
    });
    const parsed = bodySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Укажите startParam или inviteCode' });
    }

    const raw = (parsed.data.inviteCode || parsed.data.startParam || '').trim();
    const inviteCode = raw.startsWith('raid_') ? raw.slice(5) : raw;
    if (!inviteCode) {
      return reply.code(400).send({ error: 'Некорректный код приглашения' });
    }

    const raid = await prisma.activeRaid.findUnique({
      where: { inviteCode },
      include: raidInclude,
    });

    if (!raid) {
      return reply.code(404).send({ error: 'Рейд не найден' });
    }

    const now = new Date();
    if (raid.status === 'ACTIVE' && raid.expiresAt <= now) {
      await prisma.activeRaid.update({
        where: { id: raid.id },
        data: { status: 'EXPIRED' },
      });
      return reply.code(410).send({ error: 'Время рейда истекло, босс сбежал' });
    }

    const user = request.currentUser;
    let referralBonusGranted = false;

    // Bind referrer if new user joining someone else's raid
    if (!user.referrerId && raid.creatorId !== user.id && request.isNewUser) {
      const creator = await prisma.user.findUnique({ where: { id: raid.creatorId } });
      if (creator) {
        await prisma.$transaction([
          prisma.user.update({
            where: { id: user.id },
            data: {
              referrerId: creator.telegramId,
              credits: { increment: 500n },
              energy: { increment: 20 },
            },
          }),
          prisma.user.update({
            where: { id: creator.id },
            data: {
              credits: { increment: 500n },
              energy: { increment: 20 },
            },
          }),
        ]);
        referralBonusGranted = true;
      }
    }

    // Join raid with free ally strike available (for non-creator)
    await prisma.raidParticipant.upsert({
      where: { raidId_userId: { raidId: raid.id, userId: user.id } },
      update: {},
      create: {
        raidId: raid.id,
        userId: user.id,
        damageDealt: 0n,
        hitsCount: 0,
        freeAllyStrikeUsed: raid.creatorId === user.id,
      },
    });

    const refreshedRaid = await prisma.activeRaid.findUniqueOrThrow({
      where: { id: raid.id },
      include: raidInclude,
    });

    const refreshedUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });

    return {
      raid: serializeRaid(refreshedRaid, user.id, buildRaidInviteLink(refreshedRaid.inviteCode)),
      user: serializeUser(refreshedUser),
      referralBonusGranted,
    };
  });

  app.post('/api/raids/:raidId/attack', { preHandler: authenticateRequest }, async (request, reply) => {
    const paramsSchema = z.object({ raidId: z.string().uuid() });
    const bodySchema = z.object({ useAllyStrike: z.boolean().optional() });

    const pParsed = paramsSchema.safeParse(request.params);
    const bParsed = bodySchema.safeParse(request.body ?? {});
    if (!pParsed.success || !bParsed.success) {
      return reply.code(400).send({ error: 'Некорректные параметры атаки' });
    }

    const { raidId } = pParsed.data;
    const useAllyStrike = Boolean(bParsed.data.useAllyStrike);
    const user = request.currentUser;
    const now = new Date();

    const raid = await prisma.activeRaid.findUnique({
      where: { id: raidId },
      include: raidInclude,
    });

    if (!raid) {
      return reply.code(404).send({ error: 'Рейд не найден' });
    }
    if (raid.status !== 'ACTIVE') {
      return reply.code(400).send({ error: 'Рейд уже завершён' });
    }
    if (raid.expiresAt <= now) {
      await prisma.activeRaid.update({ where: { id: raid.id }, data: { status: 'EXPIRED' } });
      return reply.code(410).send({ error: 'Время вышло — босс сбежал!' });
    }

    // Ensure participant record exists
    let participant = raid.participants.find((p) => p.userId === user.id);
    if (!participant) {
      participant = await prisma.raidParticipant.create({
        data: {
          raidId: raid.id,
          userId: user.id,
          damageDealt: 0n,
          hitsCount: 0,
          freeAllyStrikeUsed: raid.creatorId === user.id,
        },
        include: {
          user: {
            select: {
              id: true,
              telegramId: true,
              username: true,
              firstName: true,
              level: true,
              vipUntil: true,
            },
          },
        },
      });
    }

    const equippedCards = await prisma.userCard.findMany({
      where: { userId: user.id, isEquipped: true },
      include: { card: true },
    });
    const stats = calculatePlayerStats(user, equippedCards, now);

    let damage = 0;
    let isCrit = false;
    let isMegaCrit = false;
    let isAllyStrike = false;
    let energySpent = 0;
    let critBuffConsumed = false;

    if (useAllyStrike) {
      if (raid.creatorId === user.id || participant.freeAllyStrikeUsed) {
        return reply.code(400).send({ error: 'Бесплатный удар союзника недоступен или уже использован' });
      }
      isAllyStrike = true;
      isCrit = true;
      damage = Math.max(1, Math.round(Number(raid.maxHp) * 0.2));
    } else {
      if (user.energy < ATTACK_ENERGY_COST) {
        return reply.code(400).send({ error: 'Недостаточно энергии (нужно 5 ⚡)' });
      }
      energySpent = ATTACK_ENERGY_COST;

      if (user.critBuffHitsLeft > 0) {
        isCrit = true;
        isMegaCrit = true;
        critBuffConsumed = true;
        damage = Math.round(stats.totalDamage * 5.0);
      } else {
        isCrit = Math.random() < stats.critChance;
        const variance = 0.92 + Math.random() * 0.16; // +-8% combat variance
        damage = Math.max(
          1,
          Math.round(stats.totalDamage * variance * (isCrit ? stats.critMultiplier : 1))
        );
      }
    }

    const damageBigInt = BigInt(damage);
    const newHp = raid.currentHp > damageBigInt ? raid.currentHp - damageBigInt : 0n;
    const isBossDefeated = newHp === 0n;

    // Update raid, participant, and user energy/buffs atomically
    await prisma.$transaction([
      prisma.activeRaid.update({
        where: { id: raid.id },
        data: {
          currentHp: newHp,
          status: isBossDefeated ? 'WON' : 'ACTIVE',
        },
      }),
      prisma.raidParticipant.update({
        where: { raidId_userId: { raidId: raid.id, userId: user.id } },
        data: {
          damageDealt: { increment: damageBigInt },
          hitsCount: { increment: 1 },
          ...(isAllyStrike ? { freeAllyStrikeUsed: true } : {}),
        },
      }),
      ...(energySpent > 0 || critBuffConsumed
        ? [
            prisma.user.update({
              where: { id: user.id },
              data: {
                ...(energySpent > 0 ? { energy: { decrement: energySpent } } : {}),
                ...(critBuffConsumed ? { critBuffHitsLeft: { decrement: 1 } } : {}),
              },
            }),
          ]
        : []),
    ]);

    // Update clan weekly damage if user is in a clan
    if (user.clanId) {
      const updatedClan = await prisma.clan.update({
        where: { id: user.clanId },
        data: { totalWeeklyDamage: { increment: damageBigInt } },
      });
      await updateClanLeaderboardCache(updatedClan.id, updatedClan.totalWeeklyDamage);
    }

    // Notify raid creator on ally strike (non-blocking)
    if (isAllyStrike) {
      const creator = await prisma.user.findUnique({ where: { id: raid.creatorId } });
      if (creator) {
        void sendRaidAllyNotification(creator.telegramId, user.username, user.firstName);
      }
    }

    let victory: {
      rewardCredits: number;
      rewardXp: number;
      leveledUp: number;
      newLevel: number;
      droppedCard: {
        isNew: boolean;
        card: ReturnType<typeof serializeCard>;
        userCard: ReturnType<typeof serializeUserCard>;
      } | null;
      boss: ReturnType<typeof serializeBoss>;
    } | null = null;

    if (isBossDefeated) {
      // Grant rewards to current attacker
      const currentUserFresh = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      const xpResult = computeLevelUp(
        currentUserFresh.level,
        currentUserFresh.xp,
        raid.boss.rewardXp
      );

      const shouldAdvanceBoss =
        raid.boss.levelOrder >= currentUserFresh.currentBossOrder &&
        currentUserFresh.currentBossOrder < 15;

      await prisma.user.update({
        where: { id: user.id },
        data: {
          credits: { increment: raid.boss.rewardCredits },
          level: xpResult.level,
          xp: xpResult.xp,
          passiveIncomePerHour: { increment: xpResult.leveledUp * 15 },
          ...(shouldAdvanceBoss ? { currentBossOrder: currentUserFresh.currentBossOrder + 1 } : {}),
        },
      });

      // Also advance creator's progression & grant rewards if creator wasn't the finishing hitter
      if (raid.creatorId !== user.id) {
        const creator = await prisma.user.findUnique({ where: { id: raid.creatorId } });
        if (creator) {
          const creatorXp = computeLevelUp(creator.level, creator.xp, raid.boss.rewardXp);
          const advanceCreator =
            raid.boss.levelOrder >= creator.currentBossOrder && creator.currentBossOrder < 15;
          await prisma.user.update({
            where: { id: creator.id },
            data: {
              credits: { increment: raid.boss.rewardCredits },
              level: creatorXp.level,
              xp: creatorXp.xp,
              passiveIncomePerHour: { increment: creatorXp.leveledUp * 15 },
              ...(advanceCreator ? { currentBossOrder: creator.currentBossOrder + 1 } : {}),
            },
          });
        }
      }

      await prisma.raidParticipant.updateMany({
        where: { raidId: raid.id },
        data: { rewardClaimed: true },
      });

      // Roll card drop for attacker
      let droppedCardPayload: {
        isNew: boolean;
        card: ReturnType<typeof serializeCard>;
        userCard: ReturnType<typeof serializeUserCard>;
      } | null = null;
      if (Math.random() <= raid.boss.cardDropChance) {
        const rolled = await rollBossDropCard(raid.boss.isElite);
        const granted = await grantCardToUser(user.id, rolled.id);
        droppedCardPayload = {
          isNew: granted.isNew,
          card: serializeCard(granted.userCard.card),
          userCard: serializeUserCard(granted.userCard),
        };
      }

      victory = {
        rewardCredits: Number(raid.boss.rewardCredits),
        rewardXp: raid.boss.rewardXp,
        leveledUp: xpResult.leveledUp,
        newLevel: xpResult.level,
        droppedCard: droppedCardPayload,
        boss: serializeBoss(raid.boss),
      };
    }

    const updatedRaid = await prisma.activeRaid.findUniqueOrThrow({
      where: { id: raid.id },
      include: raidInclude,
    });
    const updatedUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    const updatedEquipped = await prisma.userCard.findMany({
      where: { userId: user.id, isEquipped: true },
      include: { card: true },
    });

    const serializedRaid = serializeRaid(
      updatedRaid,
      user.id,
      buildRaidInviteLink(updatedRaid.inviteCode)
    );
    await cacheRaidState(updatedRaid.id, {
      currentHp: serializedRaid.currentHp,
      status: updatedRaid.status,
    });

    return {
      hit: {
        damage,
        isCrit,
        isMegaCrit,
        isAllyStrike,
        energySpent,
      },
      raid: serializedRaid,
      user: serializeUser(updatedUser),
      stats: calculatePlayerStats(updatedUser, updatedEquipped),
      victory,
    };
  });
}
