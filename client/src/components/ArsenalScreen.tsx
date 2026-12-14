import React, { useMemo, useState } from 'react';
import { ArrowUpCircle, CheckCircle2, Crosshair, Lock, Shield, Sparkles, Swords } from 'lucide-react';
import type { CardDTO, CardSlot, PlayerStats, UserCardDTO, UserProfile } from '../types/game';
import { api } from '../lib/api';
import { hapticImpact, hapticNotification } from '../lib/telegram';
import { CardSvgArt, RARITY_STYLE, SLOT_LABEL } from './CyberIcons';

const SLOTS: CardSlot[] = ['WEAPON', 'ARMOR', 'GADGET', 'DRONE'];

interface ArsenalScreenProps {
  user: UserProfile;
  stats: PlayerStats;
  catalog: CardDTO[];
  owned: UserCardDTO[];
  onDataChange: (owned: UserCardDTO[], stats: PlayerStats, user?: UserProfile) => void;
  onNotify: (msg: string) => void;
}

export const ArsenalScreen: React.FC<ArsenalScreenProps> = ({
  user,
  stats,
  catalog,
  owned,
  onDataChange,
  onNotify,
}) => {
  const [slotFilter, setSlotFilter] = useState<CardSlot | 'ALL'>('ALL');
  const [busyCardId, setBusyCardId] = useState<number | null>(null);

  const ownedByCardId = useMemo(() => {
    const map = new Map<number, UserCardDTO>();
    for (const uc of owned) {
      map.set(uc.cardId, uc);
    }
    return map;
  }, [owned]);

  const equippedBySlot = useMemo(() => {
    const map = new Map<CardSlot, UserCardDTO>();
    for (const uc of owned) {
      if (uc.isEquipped) {
        map.set(uc.card.slot, uc);
      }
    }
    return map;
  }, [owned]);

  const filteredCatalog = useMemo(() => {
    const list = slotFilter === 'ALL' ? catalog : catalog.filter((c) => c.slot === slotFilter);
    // Owned cards first, then by baseDps desc
    return [...list].sort((a, b) => {
      const aOwned = ownedByCardId.has(a.id) ? 1 : 0;
      const bOwned = ownedByCardId.has(b.id) ? 1 : 0;
      if (aOwned !== bOwned) return bOwned - aOwned;
      return b.baseDps - a.baseDps;
    });
  }, [catalog, slotFilter, ownedByCardId]);

  const handleEquip = async (cardId: number) => {
    if (busyCardId !== null) return;
    setBusyCardId(cardId);
    hapticImpact('light');
    try {
      const res = await api.equipCard(cardId);
      onDataChange(res.owned, res.stats);
      onNotify('Карта экипирована в слот!');
    } catch (err) {
      hapticNotification('error');
      onNotify((err as Error).message);
    } finally {
      setBusyCardId(null);
    }
  };

  const handleUpgrade = async (cardId: number) => {
    if (busyCardId !== null) return;
    setBusyCardId(cardId);
    try {
      const res = await api.upgradeCard(cardId);
      hapticImpact('medium');
      onDataChange(res.owned, res.stats, res.user);
      onNotify(
        `Улучшено! ${res.upgradedCard.card.name} -> LVL ${res.upgradedCard.level} (${res.upgradedCard.currentDps} DPS)`
      );
    } catch (err) {
      hapticNotification('error');
      onNotify((err as Error).message);
    } finally {
      setBusyCardId(null);
    }
  };

  return (
    <div className="space-y-3 pb-4">
      {/* Combat Stats Banner */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl glass-panel p-2.5 text-center border-[#00F0FF]/25">
          <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
            <Swords className="w-3 h-3 text-[#00F0FF]" /> УРОН / УДАР
          </div>
          <div className="text-base font-mono font-black text-[#00F0FF]">{stats.totalDamage}</div>
        </div>
        <div className="rounded-xl glass-panel p-2.5 text-center border-[#FFB703]/25">
          <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
            <Crosshair className="w-3 h-3 text-[#FFB703]" /> ШАНС КРИТА
          </div>
          <div className="text-base font-mono font-black text-[#FFB703]">
            {Math.round(stats.critChance * 100)}%
          </div>
        </div>
        <div className="rounded-xl glass-panel p-2.5 text-center border-[#9D4EDD]/30">
          <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
            <Shield className="w-3 h-3 text-[#C77DFF]" /> КАРТ В СБОРЕ
          </div>
          <div className="text-base font-mono font-black text-white">
            {owned.length}/{catalog.length}
          </div>
        </div>
      </div>

      {/* 4 Equipment Slots */}
      <div className="rounded-2xl glass-panel p-3">
        <div className="text-xs font-bold text-slate-300 mb-2 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#00F0FF]" />
          Экипировка (4 слота)
        </div>
        <div className="grid grid-cols-4 gap-2">
          {SLOTS.map((slot) => {
            const eq = equippedBySlot.get(slot);
            const rarity = eq ? RARITY_STYLE[eq.card.rarity] : null;
            return (
              <button
                key={slot}
                onClick={() => setSlotFilter(slotFilter === slot ? 'ALL' : slot)}
                className={`rounded-xl p-2 flex flex-col items-center text-center border transition ${
                  eq && rarity
                    ? `${rarity.border} ${rarity.bg}`
                    : 'border-dashed border-white/15 bg-white/[0.02]'
                }`}
              >
                <span className="text-[9px] font-mono uppercase text-slate-400">
                  {SLOT_LABEL[slot]}
                </span>
                {eq ? (
                  <>
                    <CardSvgArt
                      svgType={eq.card.svgType}
                      rarity={eq.card.rarity}
                      className="w-10 h-10 my-1"
                    />
                    <span className="text-[10px] font-mono font-bold text-white">
                      LVL {eq.level}
                    </span>
                    <span className="text-[9px] font-mono text-[#00F0FF]">{eq.currentDps} DPS</span>
                  </>
                ) : (
                  <div className="my-3 text-[10px] text-slate-500">Пусто</div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Slot Filter Pills */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {(['ALL', ...SLOTS] as const).map((s) => (
          <button
            key={s}
            onClick={() => setSlotFilter(s)}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 transition ${
              slotFilter === s
                ? 'bg-[#00F0FF] text-[#090A0F]'
                : 'glass-panel text-slate-300 hover:text-white'
            }`}
          >
            {s === 'ALL' ? 'Все карты' : SLOT_LABEL[s]}
          </button>
        ))}
      </div>

      {/* Collection Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        {filteredCatalog.map((card) => {
          const uc = ownedByCardId.get(card.id);
          const style = RARITY_STYLE[card.rarity];
          const canUpgrade =
            uc && uc.copies >= uc.requiredCopies && user.credits >= uc.upgradeCost;
          const copiesPct = uc
            ? Math.min(100, Math.round((uc.copies / Math.max(1, uc.requiredCopies)) * 100))
            : 0;

          return (
            <div
              key={card.id}
              className={`rounded-2xl glass-panel p-2.5 border flex flex-col justify-between relative ${
                uc ? `${style.border} ${style.glow}` : 'border-white/10 opacity-55'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${style.bg} ${style.text}`}>
                    {style.label}
                  </span>
                  {uc ? (
                    <span className="text-[10px] font-mono font-bold text-white">
                      LVL {uc.level}
                    </span>
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                  )}
                </div>

                <div className="flex items-center gap-2 my-1.5">
                  <CardSvgArt
                    svgType={card.svgType}
                    rarity={card.rarity}
                    className="w-11 h-11 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white leading-tight line-clamp-2">
                      {card.name}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{SLOT_LABEL[card.slot]}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono mt-1.5 px-1">
                  <span className="text-[#00F0FF] font-bold">
                    {uc ? uc.currentDps : card.baseDps} DPS
                  </span>
                  <span className="text-[#FFB703]">+{Math.round(card.baseCritChance * 100)}% CRIT</span>
                </div>
              </div>

              {uc ? (
                <div className="mt-2 space-y-1.5">
                  {/* Copies progress bar */}
                  <div>
                    <div className="flex justify-between text-[9px] font-mono text-slate-400 mb-0.5">
                      <span>Копии</span>
                      <span>
                        {uc.copies}/{uc.requiredCopies}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#00F0FF] to-[#9D4EDD]"
                        style={{ width: `${copiesPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => handleEquip(card.id)}
                      disabled={uc.isEquipped || busyCardId === card.id}
                      className={`py-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition ${
                        uc.isEquipped
                          ? 'bg-[#00F0FF]/20 text-[#00F0FF] border border-[#00F0FF]/40'
                          : 'bg-white/10 text-white hover:bg-white/20 active:scale-95'
                      }`}
                    >
                      {uc.isEquipped ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" /> Надето
                        </>
                      ) : (
                        'Надеть'
                      )}
                    </button>

                    <button
                      onClick={() => handleUpgrade(card.id)}
                      disabled={!canUpgrade || busyCardId === card.id}
                      className={`py-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-0.5 transition ${
                        canUpgrade
                          ? 'bg-gradient-to-r from-[#FFB703] to-[#FB8500] text-[#090A0F] active:scale-95'
                          : 'bg-white/5 text-slate-400 cursor-not-allowed'
                      }`}
                      title={`Улучшить за ${uc.upgradeCost} CR и ${uc.requiredCopies} коп.`}
                    >
                      <ArrowUpCircle className="w-3 h-3" />
                      {uc.upgradeCost}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2 py-1.5 rounded-lg bg-white/5 text-center text-[10px] text-slate-400">
                  Дроп с боссов / кейсов
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
