// Signed-initData E2E against a running API: profile + story upload/serve.
// Usage: BOT_TOKEN=... API=http://localhost:3001 node server/scripts/verify-prod.mjs
import crypto from 'crypto';
import zlib from 'zlib';

const token = process.env.BOT_TOKEN;
const API = process.env.API || 'http://localhost:3001';

const params = {
  auth_date: String(Math.floor(Date.now() / 1000)),
  query_id: 'AAE_prod_test',
  user: JSON.stringify({ id: 777000111, first_name: 'Prod', username: 'prod_tester' }),
};
const dcs = Object.entries(params).map(([k, v]) => `${k}=${v}`).sort().join('\n');
const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
const hash = crypto.createHmac('sha256', secret).update(dcs).digest('hex');
const initData = new URLSearchParams({ ...params, hash }).toString();
const auth = { Authorization: `tma ${initData}` };

// Minimal valid 1x1 PNG
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (const b of buf) { c = (crc ^ b) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
const ihdr = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(Buffer.from([0, 0, 240, 255]))),
  chunk('IEND', Buffer.alloc(0)),
]);

const profile = await fetch(`${API}/api/profile`, { headers: auth });
const pj = await profile.json();
console.log('profile', profile.status, pj.user?.username, 'energy', pj.user?.energy);

const up = await fetch(`${API}/api/stories`, {
  method: 'POST',
  headers: { ...auth, 'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https', Host: 'api.example.com' },
  body: JSON.stringify({ dataUrl: `data:image/png;base64,${png.toString('base64')}` }),
});
const uj = await up.json();
console.log('upload', up.status, uj.url);

const id = uj.id;
const img = await fetch(`${API}/media/stories/${id}.png`);
const bytes = Buffer.from(await img.arrayBuffer());
console.log('serve', img.status, img.headers.get('content-type'), bytes.equals(png) ? 'bytes match' : 'MISMATCH');

const ok = profile.status === 200 && up.status === 200 && img.status === 200 && bytes.equals(png);
console.log(ok ? 'PROD CHECKS PASSED' : 'PROD CHECKS FAILED');
process.exit(ok ? 0 : 1);
