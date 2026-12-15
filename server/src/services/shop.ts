import crypto from 'crypto';
import type { Card, UserCard } from '@prisma/client';
import { prisma as root } from '../lib/prisma.js';
import { grantCardToUser, rollCardByRarityWeights, VIP_MAX_ENERGY } from './game.js';

export interface ShopItemDefinition {
  slug: string;
  title: string;
  description: string;
  starsAmount: number;
  oneTime?: boolean;
  badge?: string;
}

export const SHOP_CATALOG: Record<string, ShopItemDefinition> = {
  starter_pack: {
    slug: 'starter_pack',
    title: 'Стартовый набор Синдиката',
    description: '1 гарантированная Эпическая карта + 100 энергии + 5 000 кредитов',
    starsAmount: 35,
    oneTime: true,
    badge: 'ВЫГОДА ×4',
  },
  energy_full: {
    slug: 'energy_full',
    title: 'Инъекция Энергии +100',
    description: '+100 энергии мгновенно (сверх лимита)',
    starsAmount: 25,
  },
  crit_scroll_5: {
    slug: 'crit_scroll_5',
    title: 'Протокол Оверклока ×5',
    description: '5 зарядов гарантированного крита ×5.0 по боссу',
    starsAmount: 50,
    badge: 'ХИТ РЕЙДОВ',
  },
  vip_week: {
    slug: 'vip_week',
    title: 'VIP-Доступ (7 дней)',
    description: 'Реген 3.5 мин, макс. энергия 150, золотая рамка, ×2 пассивный доход',
    starsAmount: 120,
    badge: 'VIP',
  },
  legendary_case: {
    slug: 'legendary_case',
    title: 'Легендарный Кейс Синдиката',
    description: '75% Редкая, 20% Эпическая, 5% Легендарная карта',
    starsAmount: 150,
    badge: 'ШАНС 5% LEG',
  },
};

export function createTransactionPayload(userId: number, itemSlug: string): string {
  const nonce = crypto.randomBytes(6).toString('hex');
  return `cs_${userId}_${itemSlug}_${Date.now()}_${nonce}`;
}

export interface FulfillmentResult {
  alreadyPaid: boolean;
  itemSlug: string;
  grantedCredits?: number;
  grantedEnergy?: number;
  grantedCritHits?: number;
  vipUntil?: string | null;
  droppedCard?: {
    card: Card;
    userCard: UserCard;
    isNew: boolean;
  };
}

/**
 * Idempotent fulfillment by telegramPaymentChargeId and transaction payload.
 */
export async function fulfillStarsTransaction(
  payload: string,
  telegramPaymentChargeId: string,
  payer: bigint,
  currency: string,
  amount?: number,
): Promise<FulfillmentResult> {
  return root.$transaction(async (prisma) => {
    await prisma.$queryRaw`SELECT id FROM "User" WHERE "telegramId"=${payer} FOR UPDATE`;
    const order = await prisma.transaction.findUniqueOrThrow({
      where: { payload },
      include: { user: true },
    });
    if (
      currency !== 'XTR' ||
      payer !== order.user.telegramId ||
      (amount !== undefined && amount !== order.starsAmount) ||
      order.status === 'FAILED'
    )
      throw Error('Invalid payment');
    // Check idempotency by charge ID first
    const existingByCharge = await prisma.transaction.findUnique({
      where: { telegramPaymentChargeId },
    });
    if (existingByCharge && existingByCharge.status === 'PAID') {
      return { alreadyPaid: true, itemSlug: existingByCharge.itemSlug };
    }

    const tx = await prisma.transaction.findUnique({ where: { payload } });
    if (!tx) {
      throw new Error(`Transaction not found for payload: ${payload}`);
    }
    if (tx.status === 'PAID') {
      return { alreadyPaid: true, itemSlug: tx.itemSlug };
    }

    const user = await prisma.user.findUniqueOrThrow({ where: { id: tx.userId } });
    const result: FulfillmentResult = {
      alreadyPaid: false,
      itemSlug: tx.itemSlug,
    };

    if (tx.itemSlug === 'starter_pack') {
      if (user.starterPackBought) {
        await prisma.transaction.update({
          where: { id: tx.id },
          data: { status: 'FAILED' },
        });
        throw new Error('Starter pack already bought');
      }
      const epicCard = await rollCardByRarityWeights({ EPIC: 100 }, prisma);
      const granted = await grantCardToUser(user.id, epicCard.id, prisma);

      await prisma.user.update({
        where: { id: user.id },
        data: {
          starterPackBought: true,
          energy: { increment: 100 },
          credits: { increment: 5000n },
        },
      });
      result.grantedCredits = 5000;
      result.grantedEnergy = 100;
      result.droppedCard = {
        card: granted.userCard.card,
        userCard: granted.userCard,
        isNew: granted.isNew,
      };
    } else if (tx.itemSlug === 'energy_full') {
      await prisma.user.update({
        where: { id: user.id },
        data: { energy: { increment: 100 } },
      });
      result.grantedEnergy = 100;
    } else if (tx.itemSlug === 'crit_scroll_5') {
      await prisma.user.update({
        where: { id: user.id },
        data: { critBuffHitsLeft: { increment: 5 } },
      });
      result.grantedCritHits = 5;
    } else if (tx.itemSlug === 'vip_week') {
      const baseDate =
        user.vipUntil && user.vipUntil.getTime() > Date.now() ? user.vipUntil : new Date();
      const newVipUntil = new Date(baseDate.getTime() + 7 * 24 * 60 * 60 * 1000);
      await prisma.user.update({
        where: { id: user.id },
        data: {
          vipUntil: newVipUntil,
          maxEnergy: VIP_MAX_ENERGY,
        },
      });
      result.vipUntil = newVipUntil.toISOString();
    } else if (tx.itemSlug === 'legendary_case') {
      const rolledCard = await rollCardByRarityWeights(
        {
          RARE: 75,
          EPIC: 20,
          LEGENDARY: 5,
        },
        prisma,
      );
      const granted = await grantCardToUser(user.id, rolledCard.id, prisma);
      result.droppedCard = {
        card: granted.userCard.card,
        userCard: granted.userCard,
        isNew: granted.isNew,
      };
    } else {
      throw new Error(`Unknown shop item slug: ${tx.itemSlug}`);
    }

    await prisma.transaction.update({
      where: { id: tx.id },
      data: {
        status: 'PAID',
        droppedCardId: result.droppedCard?.card.id,
        telegramPaymentChargeId,
      },
    });

    return result;
  });
}
