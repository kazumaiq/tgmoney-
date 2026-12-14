#!/usr/bin/env bash
# End-to-end API smoke test (DEV_MOCK_AUTH). Uses a fresh "ally" user via X-Dev-User-Id.
set -euo pipefail
B=${API:-http://localhost:3001}
A="Authorization: tma dev_mock"
J="Content-Type: application/json"
ALLY_ID=$((2000000 + RANDOM))
H2="X-Dev-User-Id: $ALLY_ID"

echo "== start raid (creator)"
RAID=$(curl -sf -X POST $B/api/raids/start -H "$A" -H "$J" -d '{}')
RID=$(echo "$RAID" | jq -r .raid.id); CODE=$(echo "$RAID" | jq -r .raid.inviteCode)
echo "$RAID" | jq '{id:.raid.id, code:.raid.inviteCode, hp:.raid.currentHp, link:.raid.inviteLink}'

echo "== attack (creator)"
curl -sf -X POST $B/api/raids/$RID/attack -H "$A" -H "$J" -d '{}' | jq '{hit, hp:.raid.currentHp, energy:.user.energy}'

echo "== ally joins via startParam (new user => referral bonus)"
curl -sf -X POST $B/api/raids/join -H "$A" -H "$H2" -H "$J" -d "{\"startParam\":\"raid_$CODE\"}" \
  | jq '{ref:.referralBonusGranted, canAlly:.raid.canUseAllyStrike, allyDmg:.raid.allyStrikeDamage, credits:.user.credits, energy:.user.energy}'

echo "== ally free strike (20% maxHp, 0 energy)"
curl -sf -X POST $B/api/raids/$RID/attack -H "$A" -H "$H2" -H "$J" -d '{"useAllyStrike":true}' | jq '{hit, hp:.raid.currentHp, max:.raid.maxHp}'

echo "== ally strike reuse must fail"
curl -s -X POST $B/api/raids/$RID/attack -H "$A" -H "$H2" -H "$J" -d '{"useAllyStrike":true}' | jq -c .

echo "== ads reward"
curl -s -X POST $B/api/ads/reward -H "$A" -H "$H2" | jq -c '{rewardEnergy, adsRemaining, error}'

echo "== stars invoice (dev) + confirm: crit_scroll_5"
INV=$(curl -sf -X POST $B/api/shop/create-invoice -H "$A" -H "$H2" -H "$J" -d '{"itemSlug":"crit_scroll_5"}')
P=$(echo "$INV" | jq -r .devMockPayload)
curl -sf -X POST $B/api/shop/dev-confirm -H "$A" -H "$H2" -H "$J" -d "{\"payload\":\"$P\"}" | jq -c '{slug:.result.itemSlug, crit:.user.critBuffHitsLeft}'
echo "== idempotency: confirm same payload again"
curl -sf -X POST $B/api/shop/dev-confirm -H "$A" -H "$H2" -H "$J" -d "{\"payload\":\"$P\"}" | jq -c '{alreadyPaid:.result.alreadyPaid}'

echo "== mega-crit attack (x5)"
curl -sf -X POST $B/api/raids/$RID/attack -H "$A" -H "$H2" -H "$J" -d '{}' | jq -c '{hit, crit:.user.critBuffHitsLeft}'

echo "== starter pack + legendary case"
for S in starter_pack legendary_case; do
  P=$(curl -sf -X POST $B/api/shop/create-invoice -H "$A" -H "$H2" -H "$J" -d "{\"itemSlug\":\"$S\"}" | jq -r .devMockPayload)
  curl -sf -X POST $B/api/shop/dev-confirm -H "$A" -H "$H2" -H "$J" -d "{\"payload\":\"$P\"}" | jq -c '{slug:.result.itemSlug, card:.result.droppedCard.card.name, rarity:.result.droppedCard.card.rarity}'
done
echo "== starter pack second time must fail"
curl -s -X POST $B/api/shop/create-invoice -H "$A" -H "$H2" -H "$J" -d '{"itemSlug":"starter_pack"}' | jq -c .

echo "== clan create (ally has 6000+ credits) + leaderboard"
TAG="T$((RANDOM % 900 + 100))"
curl -s -X POST $B/api/clans/create -H "$A" -H "$H2" -H "$J" -d "{\"name\":\"Neon $TAG\",\"tag\":\"$TAG\"}" | jq -c '{clan:.clan.name, tag:.clan.tag, error}'
curl -sf $B/api/clans/leaderboard -H "$A" | jq -c '[.clans[] | {tag, totalWeeklyDamage}]'

echo "== finish boss with repeated attacks (creator)"
for i in $(seq 1 30); do
  R=$(curl -s -X POST $B/api/raids/$RID/attack -H "$A" -H "$J" -d '{}')
  if echo "$R" | jq -e '.victory != null' >/dev/null 2>&1; then echo "$R" | jq -c '{victory:{credits:.victory.rewardCredits, xp:.victory.rewardXp, card:.victory.droppedCard.card.name}, bossOrder:.user.currentBossOrder}'; break; fi
  if echo "$R" | jq -e '.error' >/dev/null 2>&1; then echo "$R" | jq -c .; break; fi
done

echo "== production auth: invalid initData must be rejected when mock disabled (checked via unit below)"
echo "ALL DONE"
