import { prisma } from '../lib/prisma.js';
import crypto from 'crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { config } from '../config.js';
import { redis } from '../lib/redis.js';
import { authenticateRequest } from '../middleware/auth.js';

/**
 * Telegram WebApp.shareToStory() requires a public HTTPS media URL (data: URLs are not accepted).
 * The client uploads the generated 1080x1920 PNG here, and Telegram downloads it from
 * GET /media/stories/:id.png. Images live 24h in Redis (in-memory fallback if Redis is down).
 */
const STORY_TTL_SEC = 24 * 60 * 60;
const MAX_STORY_BYTES = 4 * 1024 * 1024;
const memoryStore = new Map<string, { data: Buffer; expiresAt: number }>();

function publicBaseUrl(request: FastifyRequest): string {
  if (config.publicApiUrl) return config.publicApiUrl;
  const proto =
    (request.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0] || request.protocol;
  const host = (request.headers['x-forwarded-host'] as string | undefined) || request.headers.host;
  return `${proto}://${host}`;
}

export async function storyRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/stories', { preHandler: authenticateRequest }, async (request, reply) => {
    const parsed = z.object({ dataUrl: z.string().min(32) }).safeParse(request.body ?? {});
    if (!parsed.success || !parsed.data.dataUrl.startsWith('data:image/png;base64,')) {
      return reply.code(400).send({ error: 'Ожидается PNG в формате data URL' });
    }

    const buffer = Buffer.from(parsed.data.dataUrl.slice('data:image/png;base64,'.length), 'base64');
    const isPng =
      buffer.length > 8 &&
      buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    if (!isPng || buffer.length > MAX_STORY_BYTES) {
      return reply.code(400).send({ error: 'Некорректное изображение или превышен размер 4 МБ' });
    }

    const id = crypto.randomUUID();
    if (process.env.VERCEL) {
      await prisma.story.deleteMany({ where: { expiresAt: { lt: new Date() } } });
      await prisma.story.create({
        data: { id, data: buffer, expiresAt: new Date(Date.now() + STORY_TTL_SEC * 1000) },
      });
      return { id, url: publicBaseUrl(request) + '/media/stories/' + id + '.png' };
    }
    let stored = false;
    if (redis.status === 'ready') {
      try {
        await redis.set(`story:${id}`, buffer.toString('base64'), 'EX', STORY_TTL_SEC);
        stored = true;
      } catch {
        stored = false;
      }
    }
    if (!stored) {
      const now = Date.now();
      for (const [key, value] of memoryStore) {
        if (value.expiresAt <= now) memoryStore.delete(key);
      }
      if (memoryStore.size >= 32) return reply.code(503).send({ error: 'Story storage full' });
      memoryStore.set(id, { data: buffer, expiresAt: now + STORY_TTL_SEC * 1000 });
    }

    return { id, url: `${publicBaseUrl(request)}/media/stories/${id}.png` };
  });

  app.get('/media/stories/:file', async (request, reply) => {
    const parsed = z
      .object({ file: z.string().regex(/^[0-9a-f-]{36}\.png$/) })
      .safeParse(request.params);
    if (!parsed.success) {
      return reply.code(404).send({ error: 'Not found' });
    }
    const id = parsed.data.file.slice(0, 36);

    let data: Buffer | null = null;
    if (process.env.VERCEL) {
      const story = await prisma.story.findFirst({ where: { id, expiresAt: { gt: new Date() } } });
      if (story) data = Buffer.from(story.data);
    }
    if (redis.status === 'ready') {
      const raw = await redis.get(`story:${id}`).catch(() => null);
      if (raw) data = Buffer.from(raw, 'base64');
    }
    if (!data) {
      const mem = memoryStore.get(id);
      if (mem && mem.expiresAt > Date.now()) data = mem.data;
    }
    if (!data) {
      return reply.code(404).send({ error: 'Story image expired' });
    }

    return reply
      .header('Content-Type', 'image/png')
      .header('Cache-Control', 'public, max-age=86400')
      .send(data);
  });
}
