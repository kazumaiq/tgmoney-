import { execFileSync } from 'node:child_process';
const env = process.env;
function run(...args) {
  execFileSync('npm', args, { stdio: 'inherit', env });
}
const configured = Boolean(env.BOT_TOKEN && env.BOT_USERNAME && env.DATABASE_URL);
env.VITE_PRACTICE_ONLY = configured ? 'false' : 'true';
env.VITE_BOT_USERNAME = env.BOT_USERNAME || '';
env.VITE_APP_NAME = env.APP_NAME || 'play';
env.VITE_DEV_MOCK_AUTH = 'false';
env.VITE_API_URL = '';
env.VITE_VERCEL_GAME = 'true';
env.VITE_REGISTER_BOT = env.VERCEL_ENV === 'production' && configured ? 'true' : 'false';
env.NODE_ENV = 'production';
run('run', 'db:generate');
run('run', 'build');
if (configured && env.VERCEL_ENV === 'production') {
  if (env.DIRECT_URL) env.DATABASE_URL = env.DIRECT_URL;
  execFileSync(
    'node',
    [
      'node_modules/prisma/build/index.js',
      'migrate',
      'deploy',
      '--schema',
      'server/prisma/schema.prisma',
    ],
    { stdio: 'inherit', env },
  );
  run('run', 'db:seed');
}
