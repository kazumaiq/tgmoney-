import { Bot, InlineKeyboard, InlineQueryResultBuilder } from 'grammy';
import { config, hasRealBotToken } from '../config.js';
import { prisma } from '../lib/prisma.js';
import { buildRaidInviteLink } from '../services/game.js';
import { fulfillStarsTransaction } from '../services/shop.js';

let botInstance: Bot | null = null;

export function getBot(): Bot | null {
  if (botInstance) return botInstance;
  if (!hasRealBotToken()) {
    return null;
  }

  const bot = new Bot(config.botToken);

  // /start command with Mini App launch button
  bot.command('start', async (ctx) => {
    const keyboard = new InlineKeyboard();
    if (config.webappUrl.startsWith('https://')) {
      keyboard.webApp('⚡ ВОЙТИ В CYBER SYNDICATE', config.webappUrl);
    } else {
      keyboard.url('⚡ Открыть Mini App', `https://t.me/${config.botUsername}/${config.appName}`);
    }

    await ctx.reply(
      '🌆 *CYBER SYNDICATE*\n\n' +
        'Добро пожаловать в неоновый андеграунд. Собирай кибер-карты, вступай в Синдикат и зови друзей на добивание элитных боссов!\n\n' +
        '⚡ За каждого друга в рейде он наносит бесплатный удар на *20% HP босса*!',
      {
        parse_mode: 'Markdown',
        reply_markup: keyboard,
      },
    );
  });

  // Telegram Stars pre_checkout_query: verify PENDING transaction & answer immediately
  bot.on('pre_checkout_query', async (ctx) => {
    try {
      const payload = ctx.preCheckoutQuery.invoice_payload;
      const tx = await prisma.transaction.findUnique({
        where: { payload },
        include: { user: true },
      });

      if (
        !tx ||
        tx.status !== 'PENDING' ||
        tx.user.telegramId !== BigInt(ctx.from.id) ||
        ctx.preCheckoutQuery.currency !== 'XTR' ||
        tx.starsAmount !== ctx.preCheckoutQuery.total_amount
      ) {
        await ctx.answerPreCheckoutQuery(false, {
          error_message: 'Платёж устарел или уже обработан. Попробуйте снова.',
        });
        return;
      }

      if (tx.itemSlug === 'starter_pack' && tx.user.starterPackBought) {
        await ctx.answerPreCheckoutQuery(false, {
          error_message: 'Стартовый набор можно приобрести только один раз.',
        });
        return;
      }

      const reserved = await prisma.$transaction(async (db) => {
        await db.$queryRaw`SELECT id FROM "User" WHERE id=${tx.userId} FOR UPDATE`;
        if (
          tx.itemSlug === 'starter_pack' &&
          (await db.transaction.findFirst({
            where: {
              userId: tx.userId,
              itemSlug: tx.itemSlug,
              OR: [
                { status: 'PAID' },
                { status: 'PENDING', checkoutAt: { gt: new Date(Date.now() - 600000) } },
              ],
            },
          }))
        )
          return false;
        return (
          (
            await db.transaction.updateMany({
              where: { id: tx.id, status: 'PENDING', checkoutAt: null },
              data: { checkoutAt: new Date() },
            })
          ).count === 1
        );
      });
      if (!reserved)
        return ctx.answerPreCheckoutQuery(false, {
          error_message: 'Проверь предыдущий платёж или создай новый счёт позже.',
        });
      await ctx.answerPreCheckoutQuery(true);
    } catch (err) {
      console.error('[Bot] pre_checkout_query error:', err);
      await ctx.answerPreCheckoutQuery(false, {
        error_message: 'Временная ошибка проверки платежа.',
      });
    }
  });

  // Telegram Stars successful_payment: idempotently fulfill item
  bot.on('message:successful_payment', async (ctx) => {
    const payment = ctx.message.successful_payment;
    if (!payment) return;

    try {
      const result = await fulfillStarsTransaction(
        payment.invoice_payload,
        payment.telegram_payment_charge_id,
        BigInt(ctx.from.id),
        payment.currency,
        payment.total_amount,
      );

      if (!result.alreadyPaid) {
        let extra = '';
        if (result.droppedCard) {
          extra = `\n🎴 Получена карта: *${result.droppedCard.card.name}* (${result.droppedCard.card.rarity})`;
        }
        await ctx.reply(
          `⭐ *Оплата успешно прошла!*\nТовар начислен на твой аккаунт в CYBER SYNDICATE.${extra}`,
          { parse_mode: 'Markdown' },
        );
      }
    } catch (err) {
      console.error('[Bot] successful_payment error:', err);
      if (config.botMode === 'webhook') throw err;
    }
  });

  // Inline Mode: share a raid call or duel card in any chat
  bot.on('inline_query', async (ctx) => {
    try {
      const fromId = BigInt(ctx.from.id);
      const user = await prisma.user.findUnique({ where: { telegramId: fromId } });

      let activeRaid = null;
      if (user) {
        activeRaid = await prisma.activeRaid.findFirst({
          where: {
            creatorId: user.id,
            status: 'ACTIVE',
            expiresAt: { gt: new Date() },
          },
          include: { boss: true },
          orderBy: { createdAt: 'desc' },
        });
      }

      const results = [];

      if (activeRaid) {
        const link = buildRaidInviteLink(activeRaid.inviteCode);
        const hpPercent = Math.max(
          1,
          Math.round((Number(activeRaid.currentHp) / Number(activeRaid.maxHp)) * 100),
        );
        const kb = new InlineKeyboard().url('⚡ ВОРВАТЬСЯ В РЕЙД (-20% HP)', link);

        results.push(
          InlineQueryResultBuilder.article(
            `raid_${activeRaid.inviteCode}`,
            `🔥 Призвать на босса: ${activeRaid.boss.name} (${hpPercent}% HP)`,
            {
              description: 'Друг получит 1 бесплатный удар на 20% от макс. HP босса!',
              reply_markup: kb,
            },
          ).text(
            `🚨 *ТРЕВОГА СИНДИКАТА!*\n\n` +
              `Босс: *${activeRaid.boss.name}* (${activeRaid.boss.title})\n` +
              `Осталось HP: *${Number(activeRaid.currentHp).toLocaleString('ru-RU')} / ${Number(activeRaid.maxHp).toLocaleString('ru-RU')}* (${hpPercent}%)\n\n` +
              `⚡ Нажми кнопку ниже, чтобы ворваться и снести боссу *20% HP бесплатно*!`,
            { parse_mode: 'Markdown' },
          ),
        );
      }

      const generalLink = `https://t.me/${config.botUsername}/${config.appName}`;
      const generalKb = new InlineKeyboard().url('⚡ ИГРАТЬ В CYBER SYNDICATE', generalLink);

      results.push(
        InlineQueryResultBuilder.article('cyber_invite_duel', '⚡ Вызвать в CYBER SYNDICATE', {
          description: 'Отправить карточку приглашения в кооперативную киберпанк-RPG',
          reply_markup: generalKb,
        }).text(
          `🌆 *CYBER SYNDICATE — Вызов принят!*\n\n` +
            `Собирай кибер-карты, вступай в мой Синдикат и круши корпоративных боссов вместе!`,
          { parse_mode: 'Markdown' },
        ),
      );

      await ctx.answerInlineQuery(results, { cache_time: 10, is_personal: true });
    } catch (err) {
      console.error('[Bot] inline_query error:', err);
    }
  });

  bot.catch((err) => {
    console.error('[Bot] Unhandled error:', err.message);
  });

  botInstance = bot;
  return botInstance;
}

export async function startBot(): Promise<void> {
  if (config.botMode === 'disabled') {
    console.log('[Bot] BOT_MODE=disabled — running API without Telegram polling/webhook');
    return;
  }

  const bot = getBot();
  if (!bot) {
    console.log('[Bot] Placeholder or missing BOT_TOKEN — skipping Telegram bot startup');
    return;
  }

  if (config.botMode === 'webhook') {
    if (config.webhookUrl) {
      await bot.api.setWebhook(config.webhookUrl, {
        ...(config.webhookSecret ? { secret_token: config.webhookSecret } : {}),
        allowed_updates: ['message', 'inline_query', 'pre_checkout_query', 'callback_query'],
      });
      console.log(`[Bot] Webhook configured: ${config.webhookUrl}`);
    } else {
      console.warn('[Bot] BOT_MODE=webhook but WEBHOOK_URL is empty');
    }
    return;
  }

  // Polling mode
  bot.start({
    onStart: (botInfo) => {
      console.log(`[Bot] Polling started as @${botInfo.username}`);
    },
  });
}

export async function sendRaidAllyNotification(
  creatorTelegramId: bigint,
  allyUsername: string | null,
  allyFirstName: string,
): Promise<void> {
  const bot = getBot();
  if (!bot) return;

  const displayHandle = allyUsername ? `@${allyUsername}` : allyFirstName;
  try {
    await bot.api.sendMessage(
      creatorTelegramId.toString(),
      `⚡ ${displayHandle} ворвался в твой рейд и снес боссу 20% HP!`,
    );
  } catch (err) {
    // Gracefully ignore if user blocked the bot or never started chat
    console.warn('[Bot] Could not send ally notification:', (err as Error).message);
  }
}
