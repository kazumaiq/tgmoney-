import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Clock,
  Copy,
  Flame,
  Send,
  ShieldAlert,
  Swords,
  Users,
  Zap,
  Crown,
  Play,
} from 'lucide-react';
import type { BossDTO, PlayerStats, RaidDTO, TrophyPayload, UserProfile } from '../types/game';
import { api } from '../lib/api';
import { hapticImpact, hapticNotification, openTelegramShareLink } from '../lib/telegram';
import { BossSvgArt } from './CyberIcons';

interface FloatingNumber {
  id: number;
  damage: number;
  isCrit: boolean;
  isMegaCrit: boolean;
  isAllyStrike: boolean;
  x: number;
  y: number;
}

interface RaidScreenProps {
  user: UserProfile;
  stats: PlayerStats;
  raid: RaidDTO | null;
  currentBoss: BossDTO | null;
  bosses: BossDTO[];
  onRaidUpdate: (raid: RaidDTO | null) => void;
  onUserUpdate: (user: UserProfile, stats?: PlayerStats) => void;
  onVictory: (trophy: TrophyPayload) => void;
  onNotify: (msg: string) => void;
}

export const RaidScreen: React.FC<RaidScreenProps> = ({
  user,
  stats,
  raid,
  currentBoss,
  bosses,
  onRaidUpdate,
  onUserUpdate,
  onVictory,
  onNotify,
}) => {
  const [attacking, setAttacking] = useState(false);
  const [starting, setStarting] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [floatingNumbers, setFloatingNumbers] = useState<FloatingNumber[]>([]);
  const [remainingSec, setRemainingSec] = useState(raid?.remainingSec ?? 0);
  const [joinCodeInput, setJoinCodeInput] = useState('');

  useEffect(() => {
    setRemainingSec(raid?.remainingSec ?? 0);
  }, [raid?.id, raid?.remainingSec]);

  useEffect(() => {
    if (!raid || raid.status !== 'ACTIVE' || remainingSec <= 0) return;
    const t = setInterval(() => {
      setRemainingSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [raid?.id, raid?.status, remainingSec > 0]);

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const spawnFloatingDamage = (hit: {
    damage: number;
    isCrit: boolean;
    isMegaCrit: boolean;
    isAllyStrike: boolean;
  }) => {
    const id = Date.now() + Math.random();
    const x = 35 + Math.random() * 30;
    const y = 25 + Math.random() * 25;
    setFloatingNumbers((prev) => [...prev.slice(-8), { id, ...hit, x, y }]);
    setTimeout(() => {
      setFloatingNumbers((prev) => prev.filter((item) => item.id !== id));
    }, 950);
  };

  const handleStartRaid = async (bossOrder?: number) => {
    if (starting) return;
    setStarting(true);
    hapticImpact('medium');
    try {
      const res = await api.startRaid(bossOrder);
      onRaidUpdate(res.raid);
      onNotify(`Рейд на ${res.raid.boss.name} запущен!`);
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setStarting(false);
    }
  };

  const handleAttack = async (useAllyStrike = false) => {
    if (!raid || attacking || raid.status !== 'ACTIVE') return;
    if (!useAllyStrike && user.energy < 5) {
      hapticNotification('error');
      onNotify('Недостаточно энергии! Пополни в Магазине или посмотри рекламу.');
      return;
    }

    setAttacking(true);
    try {
      const res = await api.attackRaid(raid.id, useAllyStrike);
      setShakeKey((k) => k + 1);
      spawnFloatingDamage(res.hit);

      if (res.hit.isMegaCrit || res.hit.isAllyStrike) {
        hapticImpact('heavy');
      } else if (res.hit.isCrit) {
        hapticImpact('medium');
      } else {
        hapticImpact('light');
      }

      onUserUpdate(res.user, res.stats);

      if (res.victory) {
        hapticNotification('success');
        onRaidUpdate(null);
        onVictory({
          kind: 'BOSS_VICTORY',
          title: res.victory.boss.name,
          subtitle: res.victory.boss.title,
          svgType: res.victory.boss.svgType,
          rewardCredits: res.victory.rewardCredits,
          rewardXp: res.victory.rewardXp,
          leveledUp: res.victory.leveledUp,
          droppedCard: res.victory.droppedCard?.card ?? null,
        });
      } else {
        onRaidUpdate(res.raid);
      }
    } catch (err) {
      hapticNotification('error');
      onNotify((err as Error).message);
    } finally {
      setAttacking(false);
    }
  };

  const handleInviteFriends = () => {
    if (!raid) return;
    hapticImpact('light');
    openTelegramShareLink(
      raid.inviteLink,
      `⚡ Помоги добить босса ${raid.boss.name} в CYBER SYNDICATE! У тебя будет 1 бесплатный удар на 20% HP!`
    );
  };

  const handleCopyLink = async () => {
    if (!raid) return;
    hapticImpact('light');
    try {
      await navigator.clipboard.writeText(raid.inviteLink);
      onNotify('Ссылка на рейд скопирована!');
    } catch {
      onNotify(`Код рейда: ${raid.inviteCode}`);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCodeInput.trim();
    if (!code) return;
    try {
      const res = await api.joinRaid(code);
      onRaidUpdate(res.raid);
      onUserUpdate(res.user);
      setJoinCodeInput('');
      onNotify(
        res.referralBonusGranted
          ? 'Ты в рейде! Начислен реферальный бонус +500 CR и +20 ⚡'
          : 'Ты ворвался в рейд! Доступен бесплатный удар на 20% HP!'
      );
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  if (!raid) {
    const targetBoss = currentBoss || bosses[0];
    return (
      <div className="space-y-3 pb-4">
        {/* Current Boss Preview Card */}
        {targetBoss && (
          <div className="rounded-2xl glass-panel p-4 border border-[#00F0FF]/30 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#00F0FF]">
                СЕКТОР #{targetBoss.levelOrder} / 15
              </span>
              {targetBoss.isElite && (
                <span className="px-2 py-0.5 rounded-full bg-[#FFB703]/20 border border-[#FFB703]/60 text-[#FFB703] text-[10px] font-bold flex items-center gap-1">
                  <ShieldAlert className="w-3 h-3" /> ЭЛИТНЫЙ БОСС
                </span>
              )}
            </div>

            <div className="flex flex-col items-center my-2">
              <BossSvgArt svgType={targetBoss.svgType} isElite={targetBoss.isElite} className="w-32 h-32" />
              <h2 className="text-xl font-black text-white text-center">{targetBoss.name}</h2>
              <p className="text-xs text-slate-400 text-center">{targetBoss.title}</p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center my-3">
              <div className="rounded-xl bg-white/5 p-2">
                <div className="text-[10px] text-slate-400">HP БОССА</div>
                <div className="text-xs font-mono font-bold text-[#FF2A5F]">
                  {targetBoss.maxHp.toLocaleString('ru-RU')}
                </div>
              </div>
              <div className="rounded-xl bg-white/5 p-2">
                <div className="text-[10px] text-slate-400">НАГРАДА</div>
                <div className="text-xs font-mono font-bold text-[#FFB703]">
                  +{targetBoss.rewardCredits.toLocaleString('ru-RU')} CR
                </div>
              </div>
              <div className="rounded-xl bg-white/5 p-2">
                <div className="text-[10px] text-slate-400">ШАНС КАРТЫ</div>
                <div className="text-xs font-mono font-bold text-[#00F0FF]">
                  {Math.round(targetBoss.cardDropChance * 100)}%
                </div>
              </div>
            </div>

            <button
              onClick={() => handleStartRaid(targetBoss.levelOrder)}
              disabled={starting}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#9D4EDD] text-[#090A0F] font-black text-sm tracking-wide flex items-center justify-center gap-2 shadow-neon-cyan active:scale-95 transition disabled:opacity-60"
            >
              <Play className="w-4 h-4 fill-current" />
              {starting ? 'ЗАПУСК РЕЙДА...' : 'НАЧАТЬ РЕЙД'}
            </button>
          </div>
        )}

        {/* Join Friend's Raid by Code */}
        <form onSubmit={handleJoinByCode} className="rounded-2xl glass-panel p-3.5 space-y-2">
          <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#00F0FF]" />
            Войти в рейд друга по коду
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              placeholder="Код (например, A7X9K2P4)"
              className="flex-1 px-3 py-2 rounded-xl bg-[#090A0F]/80 border border-white/15 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#00F0FF]/20 border border-[#00F0FF]/50 text-[#00F0FF] text-xs font-bold active:scale-95 transition"
            >
              Войти
            </button>
          </div>
        </form>

        {/* Boss Progression Strip */}
        <div className="rounded-2xl glass-panel p-3.5">
          <div className="text-xs font-bold text-slate-300 mb-2">
            Прогрессия боссов (открыто {user.currentBossOrder}/15)
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 cyber-scroll">
            {bosses.map((b) => {
              const unlocked = b.levelOrder <= user.currentBossOrder;
              const isCurrent = b.levelOrder === user.currentBossOrder;
              return (
                <button
                  key={b.id}
                  disabled={!unlocked || starting}
                  onClick={() => handleStartRaid(b.levelOrder)}
                  className={`shrink-0 px-3 py-2 rounded-xl border text-left transition ${
                    isCurrent
                      ? 'border-[#00F0FF] bg-[#00F0FF]/15'
                      : unlocked
                      ? 'border-white/15 bg-white/5 hover:border-white/30'
                      : 'border-white/5 bg-white/[0.02] opacity-40 cursor-not-allowed'
                  }`}
                >
                  <div className="text-[10px] font-mono text-slate-400">
                    #{b.levelOrder} {b.isElite ? '★ ELITE' : ''}
                  </div>
                  <div className="text-xs font-bold text-white truncate max-w-[110px]">{b.name}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const hpPercent = Math.max(0, Math.min(100, (raid.currentHp / Math.max(1, raid.maxHp)) * 100));

  return (
    <div className="space-y-3 pb-4">
      {/* Active Boss Arena Card */}
      <div
        className={`rounded-2xl glass-panel p-3.5 relative overflow-hidden border ${
          raid.boss.isElite ? 'border-[#FFB703]/60 shadow-neon-gold' : 'border-[#00F0FF]/35'
        }`}
      >
        {/* Header row */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-[#00F0FF]">
                БОСС #{raid.boss.levelOrder}
              </span>
              {raid.boss.isElite && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FFB703]/20 text-[#FFB703] border border-[#FFB703]/50">
                  ЭЛИТНЫЙ
                </span>
              )}
            </div>
            <h2 className="text-lg font-black text-white truncate mt-0.5">{raid.boss.name}</h2>
            <p className="text-[11px] text-slate-400 truncate">{raid.boss.title}</p>
          </div>

          <div className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FF2A5F]/15 border border-[#FF2A5F]/40 text-[#FF2A5F] font-mono text-xs font-bold">
            <Clock className="w-3.5 h-3.5" />
            {formatCountdown(remainingSec)}
          </div>
        </div>

        {/* Boss Visual + Floating Damage Numbers */}
        <div
          className="relative flex items-center justify-center my-2 cursor-pointer"
          onClick={() => handleAttack(false)}
        >
          <motion.div
            key={shakeKey}
            initial={shakeKey > 0 ? { x: -8, scale: 0.94 } : false}
            animate={{ x: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 520, damping: 18 }}
          >
            <BossSvgArt
              svgType={raid.boss.svgType}
              isElite={raid.boss.isElite}
              className="w-32 h-32"
            />
          </motion.div>

          <AnimatePresence>
            {floatingNumbers.map((f) => (
              <motion.div
                key={f.id}
                initial={{ opacity: 1, y: 0, scale: f.isCrit ? 1.25 : 0.95 }}
                animate={{ opacity: 0, y: -58, scale: f.isMegaCrit ? 1.5 : f.isCrit ? 1.3 : 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.85, ease: 'easeOut' }}
                style={{ left: `${f.x}%`, top: `${f.y}%` }}
                className={`pointer-events-none absolute font-mono font-black drop-shadow-lg ${
                  f.isMegaCrit
                    ? 'text-2xl text-[#FFB703]'
                    : f.isAllyStrike
                    ? 'text-2xl text-[#00F0FF]'
                    : f.isCrit
                    ? 'text-xl text-[#FFB703]'
                    : 'text-base text-white'
                }`}
              >
                -{f.damage.toLocaleString('ru-RU')}
                {f.isMegaCrit ? ' ×5!' : f.isAllyStrike ? ' ALLY!' : f.isCrit ? ' CRIT!' : ''}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Animated HP Bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-slate-300 font-bold">HP БОССА</span>
            <span className="text-white font-bold">
              {raid.currentHp.toLocaleString('ru-RU')} / {raid.maxHp.toLocaleString('ru-RU')} (
              {Math.ceil(hpPercent)}%)
            </span>
          </div>
          <div className="w-full h-3.5 rounded-full bg-black/60 border border-white/10 overflow-hidden p-0.5">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-[#FF2A5F] via-[#FF5E7E] to-[#FFB703]"
              animate={{ width: `${hpPercent}%` }}
              transition={{ duration: 0.25 }}
            />
          </div>
        </div>

        {/* Combat Action Buttons */}
        <div className="mt-3 space-y-2">
          {raid.canUseAllyStrike && (
            <button
              onClick={() => handleAttack(true)}
              disabled={attacking}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FFB703] to-[#FF2A5F] text-[#090A0F] font-black text-sm flex items-center justify-center gap-2 shadow-neon-gold active:scale-95 transition"
            >
              <Flame className="w-4 h-4 fill-current" />
              УДАР СОЮЗНИКА (-{raid.allyStrikeDamage.toLocaleString('ru-RU')} HP • 0 ⚡)
            </button>
          )}

          <button
            onClick={() => handleAttack(false)}
            disabled={attacking}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#00F0FF] via-[#38BDF8] to-[#9D4EDD] text-[#090A0F] font-black text-sm flex items-center justify-center gap-2 shadow-neon-cyan active:scale-95 transition disabled:opacity-60"
          >
            <Swords className="w-4 h-4" />
            АТАКОВАТЬ (~{stats.totalDamage} УР.) • -5 <Zap className="w-3.5 h-3.5 fill-current -ml-1" />
          </button>

          {user.critBuffHitsLeft > 0 && (
            <div className="text-center text-[11px] font-bold text-[#FFB703] bg-[#FFB703]/10 border border-[#FFB703]/30 rounded-lg py-1">
              ⚡ АКТИВЕН ОВЕРКЛОК ×5 КРИТ: осталось {user.critBuffHitsLeft} уд.
            </div>
          )}
        </div>
      </div>

      {/* Invite Friends Viral Loop */}
      <div className="rounded-2xl glass-panel p-3.5 border border-[#9D4EDD]/40">
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs font-bold text-white flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#00F0FF]" />
            Позвать друзей на добивание
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#00F0FF]/15 text-[#00F0FF]">
            КОД: {raid.inviteCode}
          </span>
        </div>
        <p className="text-[11px] text-slate-400 mb-2.5">
          Каждый друг нанесёт <span className="text-[#FFB703] font-bold">20% HP босса бесплатно</span> +
          вы оба получите <span className="text-[#00F0FF] font-bold">500 CR и 20 ⚡</span> за новичка!
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={handleInviteFriends}
            className="py-2.5 rounded-xl bg-[#9D4EDD]/25 border border-[#9D4EDD]/60 text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition"
          >
            <Send className="w-3.5 h-3.5 text-[#00F0FF]" />
            Пригласить в чат
          </button>
          <button
            onClick={handleCopyLink}
            className="py-2.5 rounded-xl bg-white/5 border border-white/15 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition"
          >
            <Copy className="w-3.5 h-3.5 text-[#00F0FF]" />
            Копировать ссылку
          </button>
        </div>
      </div>

      {/* Raid Participants List */}
      <div className="rounded-2xl glass-panel p-3.5">
        <div className="text-xs font-bold text-slate-300 mb-2">
          Участники рейда ({raid.participants.length})
        </div>
        <div className="space-y-1.5">
          {raid.participants.map((p, idx) => (
            <div
              key={p.userId}
              className={`flex items-center justify-between px-2.5 py-2 rounded-xl bg-white/[0.04] border ${
                p.isVip ? 'border-[#FFB703]/45' : 'border-white/5'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[11px] font-mono text-slate-400 w-4">#{idx + 1}</span>
                <span className="text-xs font-bold text-white truncate">
                  {p.username ? `@${p.username}` : p.firstName}
                </span>
                {p.isVip && <Crown className="w-3 h-3 text-[#FFB703] shrink-0" />}
                {p.isCreator && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#00F0FF]/15 text-[#00F0FF]">
                    ЛИДЕР
                  </span>
                )}
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs font-mono font-bold text-[#00F0FF]">
                  {p.damageDealt.toLocaleString('ru-RU')} УР.
                </div>
                <div className="text-[10px] text-slate-400">{p.hitsCount} уд.</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
