import crypto from 'crypto';
import type { User, Card, UserCard, CardRarity } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { prisma as root } from '../lib/prisma.js';
import { config } from '../config.js';

export const NORMAL_MAX_ENERGY = 100;
export const VIP_MAX_ENERGY = 150;
export const NORMAL_REGEN_MS = 5 * 60 * 1000; // 5 minutes
export const VIP_REGEN_MS = 3.5 * 60 * 1000; // 3.5 minutes (210,000 ms)
export const ATTACK_ENERGY_COST = 5;
export const MAX_PASSIVE_HOURS = 12;

export function isUserVip(user: Pick<User, 'vipUntil'>, now = new Date()): boolean {
  return Boolean(user.vipUntil && user.vipUntil.getTime() > now.getTime());
}

/**
 * Lazy energy regeneration recalculated from energyUpdatedAt on every profile/action call.
 */
export async function syncUserEnergy(
  user: User,
  now = new Date(),
  prisma: Prisma.TransactionClient = root,
): Promise<User> {
  const vip = isUserVip(user, now);
  const targetMaxEnergy = vip ? VIP_MAX_ENERGY : NORMAL_MAX_ENERGY;
  const regenMs = vip ? VIP_REGEN_MS : NORMAL_REGEN_MS;

  const today = now.toISOString().slice(0, 10);
  const needsAdReset = user.lastAdResetDate !== today;

  let nextEnergy = user.energy;
  let nextEnergyUpdatedAt = user.energyUpdatedAt;

  if (user.energy >= targetMaxEnergy) {
    // Already at or above cap (e.g. from energy pack or ad), just advance timestamp
    nextEnergyUpdatedAt = now;
  } else {
    const elapsedMs = Math.max(0, now.getTime() - user.energyUpdatedAt.getTime());
    const ticks = Math.floor(elapsedMs / regenMs);
    if (ticks > 0) {
      nextEnergy = Math.min(targetMaxEnergy, user.energy + ticks);
      if (nextEnergy >= targetMaxEnergy) {
        nextEnergyUpdatedAt = now;
      } else {
        const remainderMs = elapsedMs % regenMs;
        nextEnergyUpdatedAt = new Date(now.getTime() - remainderMs);
      }
    }
  }

  const changed =
    nextEnergy !== user.energy ||
    targetMaxEnergy !== user.maxEnergy ||
    nextEnergyUpdatedAt.getTime() !== user.energyUpdatedAt.getTime() ||
    needsAdReset;

  if (!changed) {
    return user;
  }

  return prisma.user.update({
    where: { id: user.id },
    data: {
      energy: nextEnergy,
      maxEnergy: targetMaxEnergy,
      energyUpdatedAt: nextEnergyUpdatedAt,
      ...(needsAdReset ? { adsWatchedToday: 0, lastAdResetDate: today } : {}),
    },
  });
}

export interface PlayerStats {
  baseDamage: number;
  cardsDps: number;
  totalDamage: number;
  critChance: number;
  critMultiplier: number;
  nextEnergyInSec: number;
}

export function calculatePlayerStats(
  user: User,
  equippedCards: Array<UserCard & { card: Card }>,
  now = new Date(),
): PlayerStats {
  const baseDamage = 10 + user.level * 5;

  // At most 1 equipped card per slot
  const bySlot = new Map<string, UserCard & { card: Card }>();
  for (const uc of equippedCards) {
    if (uc.isEquipped && !bySlot.has(uc.card.slot)) {
      bySlot.set(uc.card.slot, uc);
    }
  }

  let cardsDpsFloat = 0;
  let bonusCrit = 0;
  for (const uc of bySlot.values()) {
    cardsDpsFloat += uc.card.baseDps * (1 + (uc.level - 1) * 0.35);
    bonusCrit += uc.card.baseCritChance;
  }

  const cardsDps = Math.round(cardsDpsFloat);
  const totalDamage = Math.round(baseDamage + cardsDpsFloat);
  const critChance = Math.min(0.65, Number((0.05 + bonusCrit).toFixed(4)));
  const critMultiplier = 2.2;

  const vip = isUserVip(user, now);
  const regenMs = vip ? VIP_REGEN_MS : NORMAL_REGEN_MS;
  let nextEnergyInSec = 0;
  if (user.energy < user.maxEnergy) {
    const elapsedMs = Math.max(0, now.getTime() - user.energyUpdatedAt.getTime());
    nextEnergyInSec = Math.max(1, Math.ceil((regenMs - (elapsedMs % regenMs)) / 1000));
  }

  return {
    baseDamage,
    cardsDps,
    totalDamage,
    critChance,
    critMultiplier,
    nextEnergyInSec,
  };
}

export function calculateAccruedPassiveCredits(user: User, now = new Date()): number {
  const elapsedMs = Math.max(0, now.getTime() - user.lastPassiveClaimAt.getTime());
  const elapsedHours = Math.min(MAX_PASSIVE_HOURS, elapsedMs / (60 * 60 * 1000));
  const rate = isUserVip(user, now) ? user.passiveIncomePerHour * 2 : user.passiveIncomePerHour;
  return Math.floor(elapsedHours * rate);
}

export function computeLevelUp(currentLevel: number, currentXp: number, xpGain: number) {
  let level = currentLevel;
  let xp = currentXp + xpGain;
  let leveledUp = 0;

  while (xp >= level * 100) {
    xp -= level * 100;
    level += 1;
    leveledUp += 1;
  }

  return { level, xp, leveledUp };
}

export function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

export function buildRaidInviteLink(inviteCode: string): string {
  return `https://t.me/${config.botUsername}/${config.appName}?startapp=raid_${inviteCode}`;
}

export async function grantCardToUser(
  userId: number,
  cardId: number,
  prisma: Prisma.TransactionClient = root,
): Promise<{
  userCard: UserCard & { card: Card };
  isNew: boolean;
}> {
  const existing = await prisma.userCard.findUnique({
    where: { userId_cardId: { userId, cardId } },
    include: { card: true },
  });

  if (existing) {
    const updated = await prisma.userCard.update({
      where: { id: existing.id },
      data: { copies: { increment: 1 } },
      include: { card: true },
    });
    return { userCard: updated, isNew: false };
  }

  const card = await prisma.card.findUniqueOrThrow({ where: { id: cardId } });

  // Auto-equip if user has no card equipped in this slot
  const equippedInSlot = await prisma.userCard.findFirst({
    where: { userId, isEquipped: true, card: { slot: card.slot } },
  });

  const created = await prisma.userCard.create({
    data: {
      userId,
      cardId,
      level: 1,
      copies: 1,
      isEquipped: !equippedInSlot,
    },
    include: { card: true },
  });

  return { userCard: created, isNew: true };
}

export async function rollCardByRarityWeights(
  weights: Partial<Record<CardRarity, number>>,
  prisma: Prisma.TransactionClient = root,
): Promise<Card> {
  const entries = Object.entries(weights) as Array<[CardRarity, number]>;
  const totalWeight = entries.reduce((sum, [, w]) => sum + w, 0);
  let roll = Math.random() * totalWeight;
  let chosenRarity: CardRarity = entries[0][0];

  for (const [rarity, weight] of entries) {
    roll -= weight;
    if (roll <= 0) {
      chosenRarity = rarity;
      break;
    }
  }

  const cards = await prisma.card.findMany({ where: { rarity: chosenRarity } });
  if (cards.length === 0) {
    const fallback = await prisma.card.findFirstOrThrow();
    return fallback;
  }
  return cards[Math.floor(Math.random() * cards.length)];
}

export async function rollBossDropCard(
  isElite: boolean,
  prisma: Prisma.TransactionClient = root,
): Promise<Card> {
  if (isElite) {
    return rollCardByRarityWeights(
      {
        RARE: 55,
        EPIC: 37,
        LEGENDARY: 8,
      },
      prisma,
    );
  }
  return rollCardByRarityWeights(
    {
      COMMON: 62,
      RARE: 28,
      EPIC: 8.5,
      LEGENDARY: 1.5,
    },
    prisma,
  );
}
