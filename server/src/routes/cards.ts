import { action } from '../lib/action.js';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticateRequest } from '../middleware/auth.js';
import { calculatePlayerStats } from '../services/game.js';
import { serializeCard, serializeUser, serializeUserCard } from '../lib/serialize.js';

export async function cardRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/cards', { preHandler: authenticateRequest }, async (request) => {
    const user = request.currentUser;

    const [allCards, userCards] = await Promise.all([
      prisma.card.findMany({
        orderBy: [{ slot: 'asc' }, { baseDps: 'asc' }],
      }),
      prisma.userCard.findMany({
        where: { userId: user.id },
        include: { card: true },
        orderBy: [{ isEquipped: 'desc' }, { level: 'desc' }],
      }),
    ]);

    const equipped = userCards.filter((uc) => uc.isEquipped);
    const stats = calculatePlayerStats(user, equipped);

    return {
      catalog: allCards.map(serializeCard),
      owned: userCards.map(serializeUserCard),
      stats,
      user: serializeUser(user),
    };
  });

  app.post(
    '/api/cards/:cardId/equip',
    { preHandler: authenticateRequest },
    action(async (request, reply, prisma, user, after) => {
      const paramsSchema = z.object({ cardId: z.coerce.number().int().positive() });
      const parsed = paramsSchema.safeParse(request.params);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'Некорректный ID карты' });
      }

      const { cardId } = parsed.data;

      const userCard = await prisma.userCard.findUnique({
        where: { userId_cardId: { userId: user.id, cardId } },
        include: { card: true },
      });

      if (!userCard) {
        return reply.code(404).send({ error: 'Карта не найдена в твоём арсенале' });
      }

      // Unequip any other card in the same slot, then equip this card
      const sameSlotCards = await prisma.userCard.findMany({
        where: { userId: user.id, card: { slot: userCard.card.slot }, isEquipped: true },
        select: { id: true },
      });

      await Promise.all([
        ...(sameSlotCards.length > 0
          ? [
              prisma.userCard.updateMany({
                where: { id: { in: sameSlotCards.map((c) => c.id) } },
                data: { isEquipped: false },
              }),
            ]
          : []),
        prisma.userCard.update({
          where: { id: userCard.id },
          data: { isEquipped: true },
        }),
      ]);

      const updatedOwned = await prisma.userCard.findMany({
        where: { userId: user.id },
        include: { card: true },
      });

      return {
        owned: updatedOwned.map(serializeUserCard),
        stats: calculatePlayerStats(
          user,
          updatedOwned.filter((c) => c.isEquipped),
        ),
      };
    }),
  );

  app.post(
    '/api/cards/:cardId/upgrade',
    { preHandler: authenticateRequest },
    action(async (request, reply, prisma, user, after) => {
      const paramsSchema = z.object({ cardId: z.coerce.number().int().positive() });
      const parsed = paramsSchema.safeParse(request.params);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'Некорректный ID карты' });
      }

      const { cardId } = parsed.data;

      const userCard = await prisma.userCard.findUnique({
        where: { userId_cardId: { userId: user.id, cardId } },
        include: { card: true },
      });

      if (!userCard) {
        return reply.code(404).send({ error: 'Карта не найдена в твоём арсенале' });
      }

      const upgradeCost = Math.round(userCard.card.baseUpgradeCost * Math.pow(1.45, userCard.level - 1));
      const requiredCopies = userCard.level;

      if (userCard.copies < requiredCopies) {
        return reply.code(400).send({
          error: `Недостаточно копий карты (нужно ${requiredCopies}, есть ${userCard.copies})`,
        });
      }

      if (user.credits < BigInt(upgradeCost)) {
        return reply.code(400).send({
          error: `Недостаточно кредитов (нужно ${upgradeCost})`,
        });
      }

      const [updatedUser, updatedCard] = await Promise.all([
        prisma.user.update({
          where: { id: user.id },
          data: { credits: { decrement: BigInt(upgradeCost) } },
        }),
        prisma.userCard.update({
          where: { id: userCard.id },
          data: {
            level: { increment: 1 },
            copies: { decrement: requiredCopies },
          },
          include: { card: true },
        }),
      ]);

      const updatedOwned = await prisma.userCard.findMany({
        where: { userId: user.id },
        include: { card: true },
      });

      return {
        upgradedCard: serializeUserCard(updatedCard),
        owned: updatedOwned.map(serializeUserCard),
        user: serializeUser(updatedUser),
        stats: calculatePlayerStats(
          updatedUser,
          updatedOwned.filter((c) => c.isEquipped),
        ),
      };
    }),
  );
}
