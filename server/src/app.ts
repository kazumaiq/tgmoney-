import { authenticateRequest } from './middleware/auth.js';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { webhookCallback } from 'grammy';
import { config, hasRealBotToken } from './config.js';
import { initRedis } from './lib/redis.js';
import { prisma } from './lib/prisma.js';
import { getBot } from './bot/bot.js';
import { profileRoutes } from './routes/profile.js';
import { raidRoutes } from './routes/raids.js';
import { cardRoutes } from './routes/cards.js';
import { clanRoutes } from './routes/clans.js';
import { shopRoutes } from './routes/shop.js';
import { storyRoutes } from './routes/stories.js';

export async function createApp() {
  if (
    config.botMode === 'webhook' &&
    (!config.webhookUrl || !/^[a-zA-Z0-9_-]{24,256}$/.test(config.webhookSecret))
  )
    throw Error('Check WEBHOOK_SECRET and WEBHOOK_URL');
  if (!config.isDev && !hasRealBotToken()) throw Error('BOT_TOKEN required');
  const app = Fastify({
    logger: {
      level: config.isDev ? 'info' : 'warn',
    },
    // Story PNG uploads (1080x1920) are sent as base64 data URLs
    bodyLimit: 6 * 1024 * 1024,
    // Behind Cloudflare Tunnel / reverse proxy
    trustProxy: true,
  });

  await app.register(cors, {
    origin: config.isDev
      ? ['http://localhost:5173', 'http://127.0.0.1:5173']
      : new URL(config.webappUrl).origin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Dev-User-Id'],
  });

  // Healthcheck
  app.get('/health', async () => {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: 'ok',
      service: 'cyber-syndicate-api',
      env: config.nodeEnv,
      devMockAuth: config.devMockAuth,
      timestamp: new Date().toISOString(),
    };
  });

  // Telegram Bot Webhook endpoint (used when BOT_MODE=webhook)
  const bot = getBot();
  const webhookHandler =
    bot && config.botMode === 'webhook' && config.webhookSecret
      ? webhookCallback(bot, 'fastify', {
          ...(config.webhookSecret ? { secretToken: config.webhookSecret } : {}),
        })
      : null;

  app.post('/telegram/webhook', async (request, reply) => {
    if (!webhookHandler) {
      return reply.code(503).send({ error: 'Bot not configured' });
    }
    return webhookHandler(request, reply);
  });

  if (process.env.VERCEL_ENV === 'production' && bot && webhookHandler) {
    let registration: Promise<unknown> | undefined;
    app.post('/api/bot/connect', { preHandler: authenticateRequest }, async () => {
      registration ??= bot.api
        .setWebhook(config.webhookUrl, {
          secret_token: config.webhookSecret,
          allowed_updates: ['message', 'inline_query', 'pre_checkout_query', 'callback_query'],
        })
        .catch((e) => {
          registration = undefined;
          throw e;
        });
      await registration;
      return { ok: true };
    });
  }
  // Register game API routes
  await app.register(profileRoutes);
  await app.register(raidRoutes);
  await app.register(cardRoutes);
  await app.register(clanRoutes);
  await app.register(shopRoutes);
  await app.register(storyRoutes);

  if (!process.env.VERCEL || process.env.REDIS_URL) await initRedis();
  await app.ready();
  return app;
}
