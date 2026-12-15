import { createApp } from './app.js';
import { config } from './config.js';
import { startBot } from './bot/bot.js';
async function bootstrap() {
  const app = await createApp();
  await startBot();

  await app.listen({ port: config.port, host: config.devMockAuth ? '127.0.0.1' : '0.0.0.0' });
  console.log(
    `[Server] CYBER SYNDICATE API listening on http://localhost:${config.port} (DEV_MOCK_AUTH=${config.devMockAuth})`,
  );
}

bootstrap().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
