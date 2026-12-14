import type { User, Card, UserCard, Boss, ActiveRaid, RaidParticipant, Clan } from '@prisma/client';

export function serializeUser(user: User) {
  const now = Date.now();
  const isVip = Boolean(user.vipUntil && user.vipUntil.getTime() > now);

  return {
    id: user.id,
    telegramId: user.telegramId.toString(),
    username: user.username,
    firstName: user.firstName,
    photoUrl: user.photoUrl,
    level: user.level,
    xp: user.xp,
    xpToNextLevel: user.level * 100,
    currentBossOrder: user.currentBossOrder,
    energy: user.energy,
    maxEnergy: user.maxEnergy,
    energyUpdatedAt: user.energyUpdatedAt.toISOString(),
    credits: Number(user.credits),
    passiveIncomePerHour: isVip ? user.passiveIncomePerHour * 2 : user.passiveIncomePerHour,
    basePassiveIncomePerHour: user.passiveIncomePerHour,
    lastPassiveClaimAt: user.lastPassiveClaimAt.toISOString(),
    vipUntil: user.vipUntil ? user.vipUntil.toISOString() : null,
    isVip,
    starterPackBought: user.starterPackBought,
    critBuffHitsLeft: user.critBuffHitsLeft,
    adsWatchedToday: user.adsWatchedToday,
    lastAdResetDate: user.lastAdResetDate,
    referrerId: user.referrerId ? user.referrerId.toString() : null,
    clanId: user.clanId,
    createdAt: user.createdAt.toISOString(),
  };
}

export function serializeCard(card: Card) {
  return {
    id: card.id,
    slug: card.slug,
    name: card.name,
    slot: card.slot,
    rarity: card.rarity,
    baseDps: card.baseDps,
    baseCritChance: card.baseCritChance,
    baseUpgradeCost: card.baseUpgradeCost,
    svgType: card.svgType,
  };
}

export function serializeUserCard(uc: UserCard & { card: Card }) {
  const currentDps = Math.round(uc.card.baseDps * (1 + (uc.level - 1) * 0.35));
  const nextLevelDps = Math.round(uc.card.baseDps * (1 + uc.level * 0.35));
  const upgradeCost = Math.round(uc.card.baseUpgradeCost * Math.pow(1.45, uc.level - 1));
  const requiredCopies = uc.level;

  return {
    id: uc.id,
    cardId: uc.cardId,
    level: uc.level,
    copies: uc.copies,
    requiredCopies,
    isEquipped: uc.isEquipped,
    currentDps,
    nextLevelDps,
    upgradeCost,
    card: serializeCard(uc.card),
  };
}

export function serializeBoss(boss: Boss) {
  return {
    id: boss.id,
    levelOrder: boss.levelOrder,
    name: boss.name,
    title: boss.title,
    isElite: boss.isElite,
    maxHp: Number(boss.maxHp),
    timeLimitSec: boss.timeLimitSec,
    rewardCredits: Number(boss.rewardCredits),
    rewardXp: boss.rewardXp,
    cardDropChance: boss.cardDropChance,
    svgType: boss.svgType,
  };
}

export function serializeRaid(
  raid: ActiveRaid & {
    boss: Boss;
    creator: Pick<User, 'id' | 'username' | 'firstName' | 'vipUntil'>;
    participants: Array<
      RaidParticipant & {
        user: Pick<User, 'id' | 'telegramId' | 'username' | 'firstName' | 'level' | 'vipUntil'>;
      }
    >;
  },
  currentUserId: number,
  inviteLink: string
) {
  const myParticipation = raid.participants.find((p) => p.userId === currentUserId);
  const canUseAllyStrike = Boolean(
    raid.status === 'ACTIVE' &&
      myParticipation &&
      raid.creatorId !== currentUserId &&
      !myParticipation.freeAllyStrikeUsed
  );

  const now = Date.now();
  return {
    id: raid.id,
    inviteCode: raid.inviteCode,
    inviteLink,
    status: raid.status,
    currentHp: Number(raid.currentHp),
    maxHp: Number(raid.maxHp),
    expiresAt: raid.expiresAt.toISOString(),
    remainingSec: Math.max(0, Math.floor((raid.expiresAt.getTime() - now) / 1000)),
    createdAt: raid.createdAt.toISOString(),
    creatorId: raid.creatorId,
    creatorName: raid.creator.username ? `@${raid.creator.username}` : raid.creator.firstName,
    boss: serializeBoss(raid.boss),
    canUseAllyStrike,
    allyStrikeDamage: Math.max(1, Math.round(Number(raid.maxHp) * 0.2)),
    participants: raid.participants
      .sort((a, b) => Number(b.damageDealt - a.damageDealt))
      .map((p) => ({
        userId: p.userId,
        telegramId: p.user.telegramId.toString(),
        username: p.user.username,
        firstName: p.user.firstName,
        level: p.user.level,
        isVip: Boolean(p.user.vipUntil && p.user.vipUntil.getTime() > now),
        damageDealt: Number(p.damageDealt),
        hitsCount: p.hitsCount,
        freeAllyStrikeUsed: p.freeAllyStrikeUsed,
        isCreator: p.userId === raid.creatorId,
      })),
  };
}

export function serializeClan(
  clan: Clan & {
    _count?: { members: number };
    members?: Array<Pick<User, 'id' | 'username' | 'firstName' | 'level' | 'vipUntil' | 'credits'>>;
  },
  memberDamageMap?: Map<number, number>
) {
  const now = Date.now();
  return {
    id: clan.id,
    name: clan.name,
    tag: clan.tag,
    ownerId: clan.ownerId,
    totalWeeklyDamage: Number(clan.totalWeeklyDamage),
    maxMembers: clan.maxMembers,
    membersCount: clan._count?.members ?? clan.members?.length ?? 0,
    createdAt: clan.createdAt.toISOString(),
    members: clan.members?.map((m) => ({
      id: m.id,
      username: m.username,
      firstName: m.firstName,
      level: m.level,
      isVip: Boolean(m.vipUntil && m.vipUntil.getTime() > now),
      isOwner: m.id === clan.ownerId,
      damageContribution: memberDamageMap?.get(m.id) ?? 0,
    })),
  };
}
