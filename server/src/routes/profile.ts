import { action } from '../lib/action.js';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { authenticateRequest } from '../middleware/auth.js';
import { calculateAccruedPassiveCredits, calculatePlayerStats } from '../services/game.js';
import { serializeUser, serializeUserCard } from '../lib/serialize.js';

export async function profileRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/profile', { preHandler: authenticateRequest }, async (request) => {
    const user = request.currentUser;
    const equippedCards = await prisma.userCard.findMany({
      where: { userId: user.id, isEquipped: true },
      include: { card: true },
    });

    const stats = calculatePlayerStats(user, equippedCards);
    const accruedPassiveCredits = calculateAccruedPassiveCredits(user);

    const clan = user.clanId
      ? await prisma.clan.findUnique({
          where: { id: user.clanId },
          select: { id: true, name: true, tag: true, totalWeeklyDamage: true },
        })
      : null;

    return {
      user: serializeUser(user),
      stats,
      accruedPassiveCredits,
      equippedCards: equippedCards.map(serializeUserCard),
      clan: clan
        ? {
            id: clan.id,
            name: clan.name,
            tag: clan.tag,
            totalWeeklyDamage: Number(clan.totalWeeklyDamage),
          }
        : null,
    };
  });

  app.post(
    '/api/profile/claim-passive',
    { preHandler: authenticateRequest },
    action(async (request, reply, prisma, user, after) => {
      const now = new Date();
      const accrued = calculateAccruedPassiveCredits(user, now);

      if (accrued <= 0) {
        return reply.code(400).send({ error: 'Пока нет накопленного пассивного дохода' });
      }

      const updated = await prisma.user.update({
        where: { id: user.id },
        data: {
          credits: { increment: BigInt(accrued) },
          lastPassiveClaimAt: now,
        },
      });

      return {
        claimed: accrued,
        user: serializeUser(updated),
      };
    }),
  );
}
