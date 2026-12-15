import { action } from '../lib/action.js';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../config.js';
import { prisma } from '../lib/prisma.js';
import { authenticateRequest } from '../middleware/auth.js';
import { getBot } from '../bot/bot.js';
import { SHOP_CATALOG, createTransactionPayload, fulfillStarsTransaction } from '../services/shop.js';
import { serializeCard, serializeUser } from '../lib/serialize.js';

const DAILY_ADS_LIMIT = 5;
const AD_REWARD_ENERGY = 30;

export async function shopRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/shop/items', { preHandler: authenticateRequest }, async (request) => {
    const user = request.currentUser;
    return {
      items: Object.values(SHOP_CATALOG),
      starterPackBought: user.starterPackBought,
      isVip: Boolean(user.vipUntil && user.vipUntil.getTime() > Date.now()),
      vipUntil: user.vipUntil ? user.vipUntil.toISOString() : null,
      adsWatchedToday: user.adsWatchedToday,
      adsLimit: DAILY_ADS_LIMIT,
      adRewardEnergy: AD_REWARD_ENERGY,
      devMockPayments: config.devMockAuth && !getBot(),
    };
  });

  app.post('/api/shop/create-invoice', { preHandler: authenticateRequest }, async (request, reply) => {
    const bodySchema = z.object({ itemSlug: z.string().min(1) });
    const parsed = bodySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Не указан itemSlug' });
    }

    const item = SHOP_CATALOG[parsed.data.itemSlug];
    if (!Object.hasOwn(SHOP_CATALOG, parsed.data.itemSlug) || !item) {
      return reply.code(404).send({ error: 'Товар не найден' });
    }

    const user = request.currentUser;
    if (item.slug === 'starter_pack' && user.starterPackBought) {
      return reply.code(400).send({ error: 'Стартовый набор уже приобретён' });
    }

    const payload = createTransactionPayload(user.id, item.slug);
    const tx = await prisma.transaction.create({
      data: {
        userId: user.id,
        payload,
        itemSlug: item.slug,
        starsAmount: item.starsAmount,
        status: 'PENDING',
      },
    });

    const bot = getBot();
    if (!bot) {
      if (config.devMockAuth && config.isDev) {
        return {
          transactionId: tx.id,
          invoiceUrl: null,
          devMockPayload: payload,
          item,
        };
      }
      return reply.code(503).send({
        error: 'Telegram Bot не настроен (проверьте BOT_TOKEN)',
      });
    }

    try {
      const invoiceUrl = await bot.api.createInvoiceLink(
        item.title,
        item.description,
        payload,
        '', // provider_token MUST be empty string for Telegram Stars (XTR)
        'XTR',
        [{ label: item.title, amount: item.starsAmount }],
      );

      return {
        transactionId: tx.id,
        invoiceUrl,
        item,
      };
    } catch (err) {
      await prisma.transaction.update({
        where: { id: tx.id },
        data: { status: 'FAILED' },
      });
      console.error('[Shop] createInvoiceLink failed:', err);
      return reply.code(502).send({ error: 'Не удалось создать счёт Telegram Stars' });
    }
  });

  // Dev-only simulated Stars confirmation when running locally without real BOT_TOKEN
  app.post('/api/shop/dev-confirm', { preHandler: authenticateRequest }, async (request, reply) => {
    if (!config.devMockAuth || !config.isDev) {
      return reply.code(403).send({ error: 'Доступно только в DEV_MOCK_AUTH режиме' });
    }

    const bodySchema = z.object({ payload: z.string().min(4) });
    const parsed = bodySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Некорректный payload' });
    }

    const fakeChargeId = `dev_xtr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const result = await fulfillStarsTransaction(
      parsed.data.payload,
      fakeChargeId,
      request.currentUser.telegramId,
      'XTR',
    );
    const updatedUser = await prisma.user.findUniqueOrThrow({
      where: { id: request.currentUser.id },
    });

    return {
      ok: true,
      result: {
        ...result,
        droppedCard: result.droppedCard
          ? {
              isNew: result.droppedCard.isNew,
              card: serializeCard(result.droppedCard.card),
            }
          : null,
      },
      user: serializeUser(updatedUser),
    };
  });

  app.get('/api/shop/orders/:id', { preHandler: authenticateRequest }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    if (!Number.isSafeInteger(id)) return reply.code(400).send({ error: 'Некорректный заказ' });
    const order = await prisma.transaction.findFirst({ where: { id, userId: req.currentUser.id } });
    if (!order) return reply.code(404).send({ error: 'Заказ не найден' });
    const card = order.droppedCardId
      ? await prisma.card.findUnique({ where: { id: order.droppedCardId } })
      : null;
    return { status: order.status, card: card ? serializeCard(card) : null };
  });
  app.get('/adsgram/reward', { logLevel: 'silent' }, async (req, reply) => {
    const secret = process.env.ADSGRAM_SECRET;
    const args = z
      .object({ key: z.string(), userid: z.string().regex(/^\d{1,16}$/) })
      .safeParse(req.query);
    if (!secret || secret.length < 32 || !args.success || args.data.key !== secret)
      return reply.code(403).send();
    await prisma.user.updateMany({
      where: { telegramId: BigInt(args.data.userid), adReceipts: { lt: 5 } },
      data: { adReceipts: { increment: 1 } },
    });
    return { ok: true };
  });

  app.post(
    '/api/ads/reward',
    { preHandler: authenticateRequest },
    action(async (request, reply, prisma, user, after) => {
      const today = new Date().toISOString().slice(0, 10);
      const watchedToday = user.lastAdResetDate === today ? user.adsWatchedToday : 0;

      if (watchedToday >= DAILY_ADS_LIMIT) {
        return reply.code(429).send({
          error: `Лимит рекламы на сегодня исчерпан (${DAILY_ADS_LIMIT}/${DAILY_ADS_LIMIT})`,
        });
      }

      if (!config.devMockAuth && user.adReceipts < 1)
        return reply.code(409).send({ error: 'Ждём подтверждение AdsGram' });
      const updated = await prisma.user.update({
        where: { id: user.id },
        data: {
          energy: { increment: AD_REWARD_ENERGY },
          adsWatchedToday: watchedToday + 1,
          ...(!config.devMockAuth ? { adReceipts: { decrement: 1 } } : {}),
          lastAdResetDate: today,
        },
      });

      return {
        rewardEnergy: AD_REWARD_ENERGY,
        adsWatchedToday: updated.adsWatchedToday,
        adsRemaining: Math.max(0, DAILY_ADS_LIMIT - updated.adsWatchedToday),
        user: serializeUser(updated),
      };
    }),
  );
}
