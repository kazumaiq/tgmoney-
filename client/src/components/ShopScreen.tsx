import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, Crown, Gift, PlayCircle, Sparkles, Star, Zap, Flame, X } from 'lucide-react';
import type { CardDTO, ShopItemDTO, TrophyPayload, UserProfile } from '../types/game';
import { api } from '../lib/api';
import { showRewardedAd } from '../lib/adsgram';
import { hapticImpact, hapticNotification, openStarsInvoice } from '../lib/telegram';
import { CardSvgArt, RARITY_STYLE } from './CyberIcons';

interface ShopScreenProps {
  onArsenal: () => void;
  user: UserProfile;
  onUserUpdate: (user: UserProfile) => void;
  onRefreshAll: () => Promise<void>;
  onLegendaryDrop: (trophy: TrophyPayload) => void;
  onNotify: (msg: string) => void;
}

export const ShopScreen: React.FC<ShopScreenProps> = ({
  onArsenal,
  user,
  onUserUpdate,
  onRefreshAll,
  onLegendaryDrop,
  onNotify,
}) => {
  const [items, setItems] = useState<ShopItemDTO[]>([]);
  const [adsWatched, setAdsWatched] = useState(user.adsWatchedToday);
  const [adsLimit, setAdsLimit] = useState(5);
  const [devMockPayments, setDevMockPayments] = useState(false);
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [adCountdown, setAdCountdown] = useState<number | null>(null);
  const [starterTimer, setStarterTimer] = useState(
    Math.max(0, 86400 - Math.floor((Date.now() - Date.parse(user.createdAt)) / 1000)),
  );

  // Case opening animation modal state
  const [caseOpening, setCaseOpening] = useState(false);
  const [revealedCard, setRevealedCard] = useState<CardDTO | null>(null);

  useEffect(() => {
    api
      .getShopItems()
      .then((res) => {
        setItems(res.items);
        setAdsWatched(res.adsWatchedToday);
        setAdsLimit(res.adsLimit);
        setDevMockPayments(res.devMockPayments);
      })
      .catch((err) => onNotify((err as Error).message));
  }, []);

  useEffect(() => {
    const t = setInterval(() => {
      setStarterTimer((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const formatStarterTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s
      .toString()
      .padStart(2, '0')}`;
  };

  const handleBuyStarsItem = async (item: ShopItemDTO) => {
    if (busySlug) return;
    setBusySlug(item.slug);
    hapticImpact('medium');

    try {
      const inv = await api.createInvoice(item.slug);

      if (inv.invoiceUrl || inv.devMockPayload) {
        if (inv.invoiceUrl) {
          const url = inv.invoiceUrl;
          const status = await new Promise<string>((resolve) => {
            if (!openStarsInvoice(url, resolve)) resolve('external');
          });
          if (status !== 'paid' && status !== 'pending') return;
        }
        const isCase = item.slug === 'legendary_case' || item.slug === 'starter_pack';
        if (isCase) {
          setCaseOpening(true);
          setRevealedCard(null);
          await new Promise((r) => setTimeout(r, 1250));
        }

        let card: CardDTO | null = null;
        if (inv.devMockPayload) {
          const confirmed = await api.confirmDevInvoice(inv.devMockPayload);
          onUserUpdate(confirmed.user);
          card = confirmed.result.droppedCard?.card || null;
        } else {
          for (let i = 0; i < 20; i++) {
            const order = await api.order(inv.transactionId);
            if (order.status === 'PAID') {
              card = order.card;
              break;
            }
            if (i === 19 || order.status === 'FAILED')
              throw Error('Платёж пока не подтверждён. Проверь сообщение бота.');
            await new Promise((resolve) => setTimeout(resolve, 700));
          }
        }
        hapticNotification('success');
        await onRefreshAll();

        if (card) {
          setRevealedCard(card);
          if (card.rarity === 'LEGENDARY') {
            onLegendaryDrop({
              kind: 'LEGENDARY_CARD',
              title: card.name,
              subtitle: `Легендарная карта • ${card.baseDps} базовый DPS`,
              rarity: card.rarity,
              svgType: card.svgType,
              droppedCard: card,
            });
          }
        } else {
          setCaseOpening(false);
          onNotify(`Покупка «${item.title}» (${item.starsAmount} ⭐) выполнена!`);
        }
      }
    } catch (err) {
      setCaseOpening(false);
      hapticNotification('error');
      onNotify((err as Error).message);
    } finally {
      setBusySlug(null);
    }
  };

  const handleWatchAd = async () => {
    if (adCountdown !== null || adsWatched >= adsLimit) return;
    hapticImpact('light');
    try {
      const adResult = await showRewardedAd({
        onMockCountdown: (sec) => setAdCountdown(sec),
      });
      if (!adResult.completed) {
        onNotify('Просмотр рекламы был прерван');
        return;
      }
      let reward;
      for (let i = 0; i < 8; i++) {
        try {
          reward = await api.claimAdReward();
          break;
        } catch (err) {
          if (!(err instanceof Error) || !err.message.includes('подтверждение') || i === 7) throw err;
          await new Promise((resolve) => setTimeout(resolve, 800));
        }
      }
      if (!reward) return;
      hapticNotification('success');
      setAdsWatched(reward.adsWatchedToday);
      onUserUpdate(reward.user);
      onNotify(`+${reward.rewardEnergy} ⚡ энергии начислено за просмотр рекламы!`);
    } catch (err) {
      setAdCountdown(null);
      hapticNotification('error');
      onNotify((err as Error).message);
    }
  };

  const starterPack = items.find((i) => i.slug === 'starter_pack');
  const regularItems = items.filter((i) => i.slug !== 'starter_pack');

  const getItemIcon = (slug: string) => {
    switch (slug) {
      case 'energy_full':
        return <Zap className="w-6 h-6 text-[#00F0FF]" />;
      case 'crit_scroll_5':
        return <Flame className="w-6 h-6 text-[#FF2A5F]" />;
      case 'vip_week':
        return <Crown className="w-6 h-6 text-[#FFB703]" />;
      case 'legendary_case':
        return <Gift className="w-6 h-6 text-[#C77DFF]" />;
      default:
        return <Sparkles className="w-6 h-6 text-[#00F0FF]" />;
    }
  };

  return (
    <div className="space-y-3 pb-4">
      <h1 className="sectionTitle">Магазин</h1>
      {/* Free Energy via AdsGram */}
      <div className="rounded-2xl glass-panel p-3.5 border border-[#00F0FF]/40 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-black text-white flex items-center gap-1.5">
            <PlayCircle className="w-4 h-4 text-[#00F0FF]" />
            Бесплатная энергия (Реклама)
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            +30 ⚡ мгновенно • Доступно сегодня: {Math.max(0, adsLimit - adsWatched)}/{adsLimit}
          </div>
        </div>
        <button
          onClick={handleWatchAd}
          disabled={adsWatched >= adsLimit || adCountdown !== null}
          className="shrink-0 px-3.5 py-2 rounded-xl bg-[#00F0FF] text-[#090A0F] font-black text-xs active:scale-95 transition disabled:opacity-40"
        >
          {adCountdown !== null
            ? `Реклама ${adCountdown}с...`
            : adsWatched >= adsLimit
              ? 'Лимит'
              : '+30 ⚡'}
        </button>
      </div>

      {/* One-time Starter Pack Banner */}
      {starterPack && !user.starterPackBought && (
        <div className="rounded-2xl p-4 bg-gradient-to-br from-[#9D4EDD]/35 via-[#111420] to-[#FFB703]/20 border border-[#FFB703]/60 shadow-neon-gold relative overflow-hidden">
          <div className="flex items-center justify-between mb-1.5">
            <span className="px-2 py-0.5 rounded-full bg-[#FFB703] text-[#090A0F] text-[10px] font-black">
              СТАРТОВЫЙ НАБОР
            </span>
            <span className="text-[11px] font-mono text-[#FFB703] flex items-center gap-1">
              {starterTimer > 0 ? (
                <>
                  <Clock className="w-3 h-3" /> {formatStarterTimer(starterTimer)}
                </>
              ) : (
                'Доступен один раз'
              )}
            </span>
          </div>
          <h3 className="text-base font-black text-white">{starterPack.title}</h3>
          <p className="text-xs text-slate-300 mt-1">{starterPack.description}</p>
          <button
            onClick={() => handleBuyStarsItem(starterPack)}
            disabled={busySlug !== null}
            className="mt-3 w-full py-3 rounded-xl bg-gradient-to-r from-[#FFB703] to-[#FB8500] text-[#090A0F] font-black text-sm flex items-center justify-center gap-1.5 shadow-neon-gold active:scale-95 transition disabled:opacity-60"
          >
            <Star className="w-4 h-4 fill-current" />
            {busySlug === starterPack.slug
              ? 'Оформление...'
              : `Забрать за ${starterPack.starsAmount} ⭐`}
          </button>
        </div>
      )}

      {/* Telegram Stars Catalog */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-bold text-slate-300">Магазин Telegram Stars (XTR)</span>
          {devMockPayments && (
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#00F0FF]/15 text-[#00F0FF]">
              DEV-СИМУЛЯЦИЯ ⭐
            </span>
          )}
        </div>

        {regularItems.map((item) => (
          <div
            key={item.slug}
            className="rounded-2xl glass-panel p-3.5 border border-white/10 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                {getItemIcon(item.slug)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black text-white truncate">{item.title}</span>
                  {item.badge && (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#9D4EDD]/30 text-[#C77DFF] shrink-0">
                      {item.badge}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 leading-snug mt-0.5">{item.description}</p>
              </div>
            </div>

            <button
              onClick={() => handleBuyStarsItem(item)}
              disabled={busySlug !== null}
              className="shrink-0 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#FFB703]/90 to-[#F59E0B] text-[#090A0F] font-black text-xs flex items-center gap-1 active:scale-95 transition disabled:opacity-50"
            >
              {busySlug === item.slug ? '...' : `${item.starsAmount} ⭐`}
            </button>
          </div>
        ))}
      </div>

      {/* Case Opening Animation Modal */}
      <AnimatePresence>
        {caseOpening && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
          >
            <div className="w-full max-w-xs rounded-2xl glass-panel border border-[#9D4EDD]/60 shadow-neon-purple p-5 text-center relative">
              {!revealedCard ? (
                <div className="py-6 flex flex-col items-center">
                  <motion.div
                    animate={{ rotate: 360, scale: [1, 1.15, 1] }}
                    transition={{ repeat: Infinity, duration: 0.9, ease: 'linear' }}
                    className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#00F0FF]/30 to-[#9D4EDD]/40 border-2 border-[#00F0FF] flex items-center justify-center mb-4"
                  >
                    <Gift className="w-10 h-10 text-[#00F0FF]" />
                  </motion.div>
                  <div className="text-sm font-black text-white tracking-wider">ДЕШИФРОВКА КЕЙСА...</div>
                  <div className="text-[11px] text-slate-400 mt-1">Генерация кибер-артефакта</div>
                </div>
              ) : (
                <motion.div
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="flex flex-col items-center"
                >
                  <button
                    onClick={() => {
                      setCaseOpening(false);
                      setRevealedCard(null);
                    }}
                    className="absolute top-3 right-3 p-1 rounded-lg bg-white/10 text-slate-300"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <span
                    className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full ${
                      RARITY_STYLE[revealedCard.rarity].bg
                    } ${RARITY_STYLE[revealedCard.rarity].text}`}
                  >
                    {RARITY_STYLE[revealedCard.rarity].label}
                  </span>
                  <CardSvgArt
                    svgType={revealedCard.svgType}
                    rarity={revealedCard.rarity}
                    className="w-24 h-24 my-3"
                  />
                  <h4 className="text-lg font-black text-white">{revealedCard.name}</h4>
                  <p className="text-xs font-mono text-[#00F0FF] mt-1">
                    {revealedCard.baseDps} DPS • +{Math.round(revealedCard.baseCritChance * 100)}% CRIT
                  </p>
                  <button
                    onClick={() => {
                      setCaseOpening(false);
                      onArsenal();
                      setRevealedCard(null);
                    }}
                    className="mt-4 w-full py-2.5 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#9D4EDD] text-[#090A0F] font-black text-xs"
                  >
                    В Арсенал
                  </button>
                </motion.div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
