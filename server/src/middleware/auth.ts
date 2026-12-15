import crypto from 'crypto';
import type { FastifyRequest, FastifyReply } from 'fastify';
import type { User } from '@prisma/client';
import { config } from '../config.js';
import { prisma } from '../lib/prisma.js';
import { syncUserEnergy } from '../services/game.js';

export interface TelegramInitUser {
  id: number;
  username?: string;
  first_name: string;
  last_name?: string;
  photo_url?: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    currentUser: User;
    isNewUser: boolean;
  }
}

const MAX_AUTH_AGE_SEC = 24 * 60 * 60; // 24 hours

export function verifyTelegramInitData(initData: string, botToken: string): TelegramInitUser | null {
  if (!initData || !botToken) return null;

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  const authDateRaw = params.get('auth_date');
  const userRaw = params.get('user');

  if (
    !hash ||
    !/^[0-9a-f]{64}$/.test(hash) ||
    new Set(params.keys()).size !== params.size ||
    !authDateRaw ||
    !userRaw
  ) {
    return null;
  }

  const authDate = Number(authDateRaw);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || nowSec - authDate > MAX_AUTH_AGE_SEC || authDate - nowSec > 300) {
    return null;
  }

  const entries: string[] = [];
  params.forEach((value, key) => {
    if (key !== 'hash') {
      entries.push(`${key}=${value}`);
    }
  });
  entries.sort();
  const dataCheckString = entries.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const hashBuf = Buffer.from(hash, 'hex');
  const computedBuf = Buffer.from(computedHash, 'hex');
  if (hashBuf.length !== computedBuf.length || !crypto.timingSafeEqual(hashBuf, computedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(userRaw) as TelegramInitUser;
    if (!parsed || typeof parsed.id !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

async function ensureStarterCard(
  userId: number,
  prisma: import('@prisma/client').Prisma.TransactionClient,
): Promise<void> {
  const starterCard = await prisma.card.findUnique({ where: { slug: 'wpn_pulse_pistol' } });
  if (!starterCard) return;

  await prisma.userCard.upsert({
    where: { userId_cardId: { userId, cardId: starterCard.id } },
    update: {},
    create: {
      userId,
      cardId: starterCard.id,
      level: 1,
      copies: 1,
      isEquipped: true,
    },
  });
}

export async function authenticateRequest(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const authHeader = request.headers.authorization;
  let tgUser: TelegramInitUser | null = null;

  if (authHeader && authHeader.startsWith('tma ')) {
    const rawInitData = authHeader.slice(4).trim();
    if (rawInitData && rawInitData !== 'dev_mock') {
      tgUser = verifyTelegramInitData(rawInitData, config.botToken);
      if (!tgUser && !config.devMockAuth) {
        reply.code(401).send({ error: 'Invalid or expired Telegram initData' });
        return;
      }
    }
  }

  if (!tgUser) {
    if (config.devMockAuth && config.nodeEnv === 'development') {
      const devIdHeader = request.headers['x-dev-user-id'];
      const devId =
        typeof devIdHeader === 'string' && /^\d+$/.test(devIdHeader) ? Number(devIdHeader) : 1000001;
      tgUser = {
        id: devId,
        username: devId === 1000001 ? 'cyber_dev' : `ally_${devId}`,
        first_name: devId === 1000001 ? 'Cyber Dev' : `Ally ${devId}`,
      };
    } else {
      reply.code(401).send({ error: 'Authorization required (tma initData)' });
      return;
    }
  }

  const telegramId = BigInt(tgUser.id);
  const identity = tgUser;
  await resetWeek();
  const data = await prisma.$transaction(async (db) => {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(${-telegramId}::bigint)`;
    await db.$queryRaw`SELECT id FROM "User" WHERE "telegramId"=${telegramId} FOR UPDATE`;
    const tgUser = identity;
    let user = await db.user.findUnique({ where: { telegramId } });
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      user = await db.user.create({
        data: {
          telegramId,
          username: tgUser.username ?? null,
          firstName: tgUser.first_name || 'Runner',
          photoUrl: tgUser.photo_url ?? null,
          lastAdResetDate: new Date().toISOString().slice(0, 10),
        },
      });
      await ensureStarterCard(user.id, db);
    } else {
      // Keep profile metadata fresh
      const needsProfileUpdate =
        (tgUser.username ?? null) !== user.username ||
        (tgUser.first_name && tgUser.first_name !== user.firstName) ||
        (tgUser.photo_url ?? null) !== user.photoUrl;

      if (needsProfileUpdate) {
        user = await db.user.update({
          where: { id: user.id },
          data: {
            username: tgUser.username ?? user.username,
            firstName: tgUser.first_name || user.firstName,
            photoUrl: tgUser.photo_url ?? user.photoUrl,
          },
        });
      }
    }

    // Lazy energy regeneration on every authenticated request
    return { user: await syncUserEnergy(user, new Date(), db), isNewUser };
  });
  const { user, isNewUser } = data;

  request.currentUser = user;
  request.isNewUser = isNewUser;
}

let week = '';
async function resetWeek() {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  const monday = date.toISOString().slice(0, 10);
  if (monday === week) return;
  await prisma.$transaction(async (db) => {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(72502)`;
    if ((await db.season.createMany({ data: [{ monday }], skipDuplicates: true })).count) {
      await db.user.updateMany({ data: { weeklyDamage: 0n } });
      await db.clan.updateMany({ data: { totalWeeklyDamage: 0n } });
      const { redis } = await import('../lib/redis.js');
      if (redis.status === 'ready')
        await redis.del('leaderboard:clans', 'leaderboard:clans:top10').catch(() => {});
    }
  });
  week = monday;
}
