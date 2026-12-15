import { createHmac } from 'node:crypto';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root .env first, then local server .env if present
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const vercel = process.env.VERCEL === '1';
const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
const origin = (
  process.env.WEBAPP_URL || (vercel && domain ? 'https://' + domain : 'http://localhost:5173')
).replace(/\/+$/, '');
const nodeEnv = !vercel && process.env.NODE_ENV === 'development' ? 'development' : 'production';
const devMockAuth = nodeEnv === 'development' && process.env.DEV_MOCK_AUTH === 'true';

export const config = {
  nodeEnv,
  isDev: nodeEnv === 'development',
  port: Number(process.env.PORT || 3001),
  botToken: process.env.BOT_TOKEN || '',
  botUsername: process.env.BOT_USERNAME || 'CyberSyndicateGameBot',
  appName: process.env.APP_NAME || 'play',
  webappUrl: origin,
  botMode: (vercel ? 'webhook' : process.env.BOT_MODE || 'disabled') as
    'polling' | 'webhook' | 'disabled',
  webhookUrl: process.env.WEBHOOK_URL || (vercel ? origin + '/telegram/webhook' : ''),
  webhookSecret:
    process.env.WEBHOOK_SECRET ||
    (vercel && process.env.BOT_TOKEN
      ? createHmac('sha256', process.env.BOT_TOKEN)
          .update('cyber-webhook:' + origin)
          .digest('hex')
      : ''),
  publicApiUrl: (process.env.PUBLIC_API_URL || (vercel ? origin : '')).replace(/\/+$/, ''),
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://cyber:cyber_secret_password@localhost:5432/cyber_syndicate?schema=public',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  devMockAuth,
};

export function hasRealBotToken(): boolean {
  return (
    Boolean(config.botToken) &&
    !config.botToken.includes('REPLACE_WITH_REAL_BOT_TOKEN') &&
    /^\d+:[A-Za-z0-9_-]{20,}$/.test(config.botToken)
  );
}
