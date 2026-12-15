import { action } from '../lib/action.js';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticateRequest } from '../middleware/auth.js';
import { serializeClan, serializeUser } from '../lib/serialize.js';
import {
  getCachedClanLeaderboard,
  setCachedClanLeaderboard,
  updateClanLeaderboardCache,
} from '../lib/redis.js';

const CLAN_CREATION_COST = 2000n;

export async function clanRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/clans/my', { preHandler: authenticateRequest }, async (request) => {
    const user = request.currentUser;
    if (!user.clanId) {
      return { clan: null };
    }

    const clan = await prisma.clan.findUnique({
      where: { id: user.clanId },
      include: {
        members: {
          select: {
            id: true,
            username: true,
            firstName: true,
            level: true,
            vipUntil: true,
            credits: true,
            weeklyDamage: true,
          },
          orderBy: { level: 'desc' },
        },
      },
    });

    if (!clan) {
      return { clan: null };
    }

    const damageMap = new Map(clan.members.map((m) => [m.id, Number(m.weeklyDamage)]));
    const serialized = serializeClan(clan, damageMap);
    if (serialized.members) {
      serialized.members.sort((a, b) => b.damageContribution - a.damageContribution);
    }

    return { clan: serialized };
  });

  app.get('/api/clans/leaderboard', { preHandler: authenticateRequest }, async () => {
    const cached = await getCachedClanLeaderboard<Array<ReturnType<typeof serializeClan>>>();
    if (cached) {
      return { clans: cached };
    }

    const clans = await prisma.clan.findMany({
      orderBy: { totalWeeklyDamage: 'desc' },
      take: 10,
      include: {
        _count: { select: { members: true } },
      },
    });

    const serialized = clans.map((c) => serializeClan(c));
    await setCachedClanLeaderboard(serialized);
    return { clans: serialized };
  });

  app.get('/api/clans/search', { preHandler: authenticateRequest }, async (request) => {
    const querySchema = z.object({ q: z.string().optional() });
    const parsed = querySchema.safeParse(request.query);
    const q = (parsed.success ? parsed.data.q : '')?.trim() ?? '';

    const numericId = /^\d+$/.test(q) ? Number(q) : null;

    const clans = await prisma.clan.findMany({
      where: q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { tag: { contains: q.toUpperCase(), mode: 'insensitive' } },
              ...(numericId ? [{ id: numericId }] : []),
            ],
          }
        : undefined,
      orderBy: { totalWeeklyDamage: 'desc' },
      take: 15,
      include: {
        _count: { select: { members: true } },
      },
    });

    return { clans: clans.map((c) => serializeClan(c)) };
  });

  app.post(
    '/api/clans/create',
    { preHandler: authenticateRequest },
    action(async (request, reply, prisma, user, after) => {
      const bodySchema = z.object({
        name: z.string().trim().min(3, 'Минимум 3 символа').max(24, 'Максимум 24 символа'),
        tag: z
          .string()
          .trim()
          .min(4, 'Тег из 4 символов')
          .max(4, 'Тег максимум 4 символа')
          .regex(/^[A-Za-z0-9]+$/, 'Тег только латиница и цифры'),
      });

      const parsed = bodySchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply
          .code(400)
          .send({ error: parsed.error.issues[0]?.message || 'Неверные данные клана' });
      }

      if (user.clanId) {
        return reply.code(400).send({ error: 'Сначала выйди из текущего Синдиката' });
      }
      if (user.credits < CLAN_CREATION_COST) {
        return reply.code(400).send({ error: 'Для создания Синдиката требуется 2 000 кредитов' });
      }

      const upperTag = parsed.data.tag.toUpperCase();
      const existing = await prisma.clan.findFirst({
        where: {
          OR: [{ name: { equals: parsed.data.name, mode: 'insensitive' } }, { tag: upperTag }],
        },
      });
      if (existing) {
        return reply.code(409).send({ error: 'Синдикат с таким названием или тегом уже существует' });
      }

      const createdClan = await (async () => {
        const tx = prisma;
        const clan = await tx.clan.create({
          data: {
            name: parsed.data.name,
            tag: upperTag,
            ownerId: user.id,
            totalWeeklyDamage: 0n,
            maxMembers: 20,
          },
        });

        await tx.user.update({
          where: { id: user.id },
          data: {
            credits: { decrement: CLAN_CREATION_COST },
            clanId: clan.id,
          },
        });

        return tx.clan.findUniqueOrThrow({
          where: { id: clan.id },
          include: {
            members: {
              select: {
                id: true,
                username: true,
                firstName: true,
                level: true,
                vipUntil: true,
                credits: true,
                weeklyDamage: true,
              },
            },
          },
        });
      })();

      await updateClanLeaderboardCache(createdClan.id, createdClan.totalWeeklyDamage);
      const updatedUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });

      return {
        clan: serializeClan(createdClan),
        user: serializeUser(updatedUser),
      };
    }),
  );

  app.post(
    '/api/clans/:clanId/join',
    { preHandler: authenticateRequest },
    action(async (request, reply, prisma, user, after) => {
      const paramsSchema = z.object({ clanId: z.coerce.number().int().positive() });
      const parsed = paramsSchema.safeParse(request.params);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'Некорректный ID Синдиката' });
      }

      if (user.clanId) {
        return reply.code(400).send({ error: 'Ты уже состоишь в Синдикате' });
      }

      const clan = await prisma.clan.findUnique({
        where: { id: parsed.data.clanId },
        include: { _count: { select: { members: true } } },
      });

      if (!clan) {
        return reply.code(404).send({ error: 'Синдикат не найден' });
      }
      if (clan._count.members >= clan.maxMembers) {
        return reply.code(400).send({ error: 'В Синдикате нет свободных мест' });
      }

      const updatedUser = await prisma.user.update({
        where: { id: user.id },
        data: { clanId: clan.id },
      });

      const fullClan = await prisma.clan.findUniqueOrThrow({
        where: { id: clan.id },
        include: {
          members: {
            select: {
              id: true,
              username: true,
              firstName: true,
              level: true,
              vipUntil: true,
              credits: true,
              weeklyDamage: true,
            },
          },
        },
      });

      return {
        clan: serializeClan(fullClan),
        user: serializeUser(updatedUser),
      };
    }),
  );

  app.post(
    '/api/clans/leave',
    { preHandler: authenticateRequest },
    action(async (request, reply, prisma, user, after) => {
      if (!user.clanId) {
        return reply.code(400).send({ error: 'Ты не состоишь в Синдикате' });
      }

      const clan = await prisma.clan.findUnique({
        where: { id: user.clanId },
        include: { members: { orderBy: { createdAt: 'asc' } } },
      });

      if (!clan) {
        await prisma.user.update({ where: { id: user.id }, data: { clanId: null, weeklyDamage: 0n } });
        return { left: true };
      }

      const remainingMembers = clan.members.filter((m) => m.id !== user.id);

      if (remainingMembers.length === 0) {
        await Promise.all([
          prisma.user.update({ where: { id: user.id }, data: { clanId: null, weeklyDamage: 0n } }),
          prisma.clan.delete({ where: { id: clan.id } }),
        ]);
      } else {
        await Promise.all([
          prisma.user.update({ where: { id: user.id }, data: { clanId: null, weeklyDamage: 0n } }),
          ...(clan.ownerId === user.id
            ? [
                prisma.clan.update({
                  where: { id: clan.id },
                  data: { ownerId: remainingMembers[0].id },
                }),
              ]
            : []),
        ]);
      }

      const updatedUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      return { left: true, user: serializeUser(updatedUser) };
    }),
  );
}
