import { Redis } from 'ioredis';
import { config } from '../config.js';

export const redis = new Redis(config.redisUrl, {
  maxRetriesPerRequest: 2,
  enableReadyCheck: true,
  lazyConnect: true,
});

redis.on('error', (err: Error) => {
  console.warn('[Redis] connection warning:', err.message);
});

export async function initRedis(): Promise<void> {
  try {
    await redis.connect();
    await redis.ping();
    console.log('[Redis] Connected successfully');
  } catch (err) {
    console.warn('[Redis] Failed to connect, continuing with DB fallback:', (err as Error).message);
  }
}

export async function cacheRaidState(raidId: string, data: Record<string, unknown>, ttlSec = 1800): Promise<void> {
  try {
    if (redis.status === 'ready') {
      await redis.set(`raid:${raidId}`, JSON.stringify(data), 'EX', Math.max(60, ttlSec));
    }
  } catch {
    // Non-fatal cache miss
  }
}

export async function updateClanLeaderboardCache(clanId: number, totalWeeklyDamage: bigint): Promise<void> {
  try {
    if (redis.status === 'ready') {
      await redis.zadd('leaderboard:clans', Number(totalWeeklyDamage), String(clanId));
      await redis.del('leaderboard:clans:top10');
    }
  } catch {
    // Non-fatal cache miss
  }
}

export async function getCachedClanLeaderboard<T>(): Promise<T | null> {
  try {
    if (redis.status === 'ready') {
      const raw = await redis.get('leaderboard:clans:top10');
      return raw ? (JSON.parse(raw) as T) : null;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function setCachedClanLeaderboard(data: unknown): Promise<void> {
  try {
    if (redis.status === 'ready') {
      await redis.set('leaderboard:clans:top10', JSON.stringify(data), 'EX', 30);
    }
  } catch {
    // ignore
  }
}
