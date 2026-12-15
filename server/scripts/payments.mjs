import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
assert.equal(process.env.NODE_ENV, 'development');
assert(['localhost', '127.0.0.1'].includes(new URL(process.env.DATABASE_URL).hostname));
process.env.BOT_TOKEN = '12345678:offline_test_abcdefghijklmnopqrstuvwxyz';
const { getBot } = await import('../dist/bot/bot.js');
const { prisma } = await import('../dist/lib/prisma.js');
const bot = getBot();
bot.botInfo = { id: 12345678, is_bot: true, username: 'offline_bot', first_name: 'Offline' };
const answers = [];
bot.api.config.use(async (_prev, method, params) => {
  if (method === 'answerPreCheckoutQuery') answers.push(params.ok);
  return { ok: true, result: true };
});
const id = Date.now();
const from = { id, is_bot: false, first_name: 'Integration' };
const user = await prisma.user.create({ data: { telegramId: BigInt(id), firstName: from.first_name } });
const payload = randomUUID();
await prisma.transaction.create({
  data: { userId: user.id, payload, itemSlug: 'energy_full', starsAmount: 25 },
});
const invoice = { currency: 'XTR', total_amount: 25, invoice_payload: payload };
for (const overrides of [
  { currency: 'USD' },
  { total_amount: 1 },
  { from: { ...from, id: id + 1 } },
  {},
]) {
  await bot.handleUpdate({
    update_id: id,
    pre_checkout_query: { id: String(id), from, ...invoice, ...overrides },
  });
}
assert.deepEqual(answers, [false, false, false, true]);
const event = {
  update_id: id + 1,
  message: {
    from,
    message_id: 1,
    chat: { type: 'private', id },
    date: Math.floor(id / 1000),
    successful_payment: {
      ...invoice,
      telegram_payment_charge_id: randomUUID(),
      provider_payment_charge_id: '',
    },
  },
};
await Promise.all([bot.handleUpdate(event), bot.handleUpdate(event)]);
const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
assert.equal(updated.energy, 200);
await prisma.$disconnect();
console.log('PASS: offline grammY checkout and duplicate payment delivery');
