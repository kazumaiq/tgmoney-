// Verifies Telegram initData HMAC-SHA256 validation and production-mode rejection.
// Run: node server/scripts/verify-auth.mjs  (after `npm --workspace=server run build`)
import crypto from 'crypto';

process.env.BOT_TOKEN = '123456789:TEST_TOKEN_abcdefghijklmnopqrstuvwxyz';
const { verifyTelegramInitData } = await import('../dist/middleware/auth.js');

function sign(params, token) {
  const dcs = Object.entries(params)
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  return crypto.createHmac('sha256', secret).update(dcs).digest('hex');
}

function build(authDate, token = process.env.BOT_TOKEN) {
  const params = {
    auth_date: String(authDate),
    query_id: 'AAE_test',
    user: JSON.stringify({ id: 42, first_name: 'Neo', username: 'neo' }),
  };
  const hash = sign(params, token);
  return new URLSearchParams({ ...params, hash }).toString();
}

const now = Math.floor(Date.now() / 1000);
const results = {
  valid: Boolean(verifyTelegramInitData(build(now), process.env.BOT_TOKEN)),
  wrongToken: Boolean(verifyTelegramInitData(build(now, '999:OTHER_TOKEN_xxxxxxxxxxxxxxxxxxxx'), process.env.BOT_TOKEN)),
  olderThan24h: Boolean(verifyTelegramInitData(build(now - 25 * 3600), process.env.BOT_TOKEN)),
  tampered: Boolean(
    verifyTelegramInitData(build(now).replace('Neo', 'Hacker'), process.env.BOT_TOKEN)
  ),
};
console.log(results);
const ok = results.valid && !results.wrongToken && !results.olderThan24h && !results.tampered;
console.log(ok ? 'AUTH CHECKS PASSED' : 'AUTH CHECKS FAILED');
process.exit(ok ? 0 : 1);
