// One Fastify instance per warm function. Vercel preserves the incoming URL on rewrites.
let instance;
export default async function handler(req, res) {
  if (!process.env.DATABASE_URL || !process.env.BOT_TOKEN || !process.env.BOT_USERNAME) {
    const health = req.url.split('?')[0] === '/health';
    res.writeHead(health ? 200 : 503, {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    });
    res.end(
      JSON.stringify(
        health
          ? { status: 'practice' }
          : { error: 'Для сетевого режима подключите Telegram и PostgreSQL' },
      ),
    );
    return;
  }
  try {
    instance ??= import('../server/dist/app.js').then(({ createApp }) => createApp());
    const app = await instance;
    // Hand the original Node stream to Fastify, including binary story responses.
    await new Promise(resolve => {
      res.once('close',resolve);
      res.once('finish',resolve);
      app.server.emit('request',req,res);
    });
  } catch (err) {
    instance = undefined;
    console.error('Function initialization failed', err.code || err.name);
    res.writeHead(503, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'Ошибка запуска API. Проверь настройки сервера.' }));
  }
}
