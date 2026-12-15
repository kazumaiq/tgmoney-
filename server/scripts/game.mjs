import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

const base = 'http://127.0.0.1:3001';
assert.equal((await (await fetch(base + '/health')).json()).devMockAuth, true);
const id = Date.now();
async function api(path, body, actor = id, status = 200) {
  const res = await fetch(base + '/api/' + path, {
    headers: { 'x-dev-user-id': String(actor), ...(body ? { 'content-type': 'application/json' } : {}) },
    method: body ? 'POST' : 'GET',
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (status) assert.equal(res.status, status, path + ' ' + JSON.stringify(data.error || data.message));
  return data;
}
const parallel = (count, fn) => Promise.all(Array.from({ length: count }, fn));
const first = await parallel(3, () => api('profile'));
assert(first.every((p) => p.stats.totalDamage === 33));
assert.equal((await api('cards')).catalog.length, 20);
assert.equal((await api('raids/current')).bosses.length, 15);
const [a, b] = await parallel(2, () => api('raids/start', {}));
assert.equal(a.raid.id, b.raid.id);
const attack = 'raids/' + a.raid.id + '/attack';
const join = { startParam: 'raid_' + a.raid.inviteCode };
assert((await api('raids/join', join, id + 1)).referralBonusGranted);
assert(!(await api('raids/join', join, id + 1)).referralBonusGranted);
const allies = await parallel(2, () => api(attack, { useAllyStrike: true }, id + 1, 0));
assert.deepEqual(
  allies.filter((a) => a.hit).map((a) => a.hit.damage),
  [120],
);
assert.equal((await api('profile')).user.energy, 120);
const ads = await parallel(7, () => api('ads/reward', {}, id, 0));
assert.equal(ads.filter((a) => a.rewardEnergy === 30).length, 5);
assert.equal((await api('profile')).user.energy, 270);
for (const [itemSlug, cost] of Object.entries({
  starter_pack: 35,
  energy_full: 25,
  crit_scroll_5: 50,
  vip_week: 120,
  legendary_case: 150,
})) {
  const order = await api('shop/create-invoice', { itemSlug });
  assert.equal(order.item.starsAmount, cost);
  const paid = await parallel(2, () => api('shop/dev-confirm', { payload: order.devMockPayload }));
  assert.equal(paid.filter((p) => p.result.alreadyPaid).length, 1);
  const receipt = await api('shop/orders/' + order.transactionId);
  assert.equal(receipt.status, 'PAID');
  if (itemSlug === 'starter_pack') assert.equal(receipt.card.rarity, 'EPIC');
}
await api('shop/create-invoice', { itemSlug: 'starter_pack' }, id, 400);
const vip = (await api('profile')).user;
assert(vip.isVip && vip.maxEnergy === 150 && vip.energy === 470 && vip.critBuffHitsLeft === 5);
const tag = randomBytes(2).toString('hex').toUpperCase();
const { clan } = await api('clans/create', { tag, name: 'Test ' + id });
await api('clans/' + clan.id + '/join', {}, id + 1);
const hits = await parallel(5, () => api(attack, {}, id, 0));
assert.equal(hits.filter((h) => h.victory).length, 1);
assert.equal((await api('clans/my')).clan.totalWeeklyDamage, 480);
assert.equal((await api('profile')).user.currentBossOrder, 2);
assert((await api('raids/current?id=' + a.raid.id, undefined, id + 1)).victory);
assert.equal((await api('profile', undefined, id + 1)).user.credits, 1000 + a.raid.boss.rewardCredits);
const starter = (await api('cards')).owned.find((c) => c.card.slug === 'wpn_pulse_pistol');
await api('cards/' + starter.cardId + '/equip', {});
assert.equal((await api('cards/' + starter.cardId + '/upgrade', {})).upgradedCard.level, 2);
console.log('PASS: concurrency, referrals, ad limit, five purchases, clan, victory, cards');
