import Fastify from 'fastify';
import cors from '@fastify/cors';
import { webhookCallback } from 'grammy';
import { config } from './config.js';
import { initRedis } from './lib/redis.js';
import { prisma } from './lib/prisma.js';
import { getBot, startBot } from './bot/bot.js';
import { profileRoutes } from './routes/profile.js';
import { raidRoutes } from './routes/raids.js';
import { cardRoutes } from './routes/cards.js';
import { clanRoutes } from './routes/clans.js';
import { shopRoutes } from './routes/shop.js';
import { storyRoutes } from './routes/stories.js';

async function bootstrap() {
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
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Dev-User-Id'],
  });

  // Healthcheck
  app.get('/api/health', async () => {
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
  const webhookHandler = bot
    ? webhookCallback(bot, 'fastify', {
        ...(config.webhookSecret ? { secretToken: config.webhookSecret } : {}),
      })
    : null;

  app.post('/api/telegram/webhook', async (request, reply) => {
    if (!webhookHandler) {
      return reply.code(503).send({ error: 'Bot not configured' });
    }
    return webhookHandler(request, reply);
  });

  // Register game API routes
  await app.register(profileRoutes);
  await app.register(raidRoutes);
  await app.register(cardRoutes);
  await app.register(clanRoutes);
  await app.register(shopRoutes);
  await app.register(storyRoutes);

  await initRedis();
  await startBot();

  await app.listen({ port: config.port, host: '0.0.0.0' });
  console.log(
    `[Server] CYBER SYNDICATE API listening on http://localhost:${config.port} (DEV_MOCK_AUTH=${config.devMockAuth})`
  );
}

bootstrap().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
