import React, { useEffect, useState } from 'react';
import { Coins, Crown, Zap, Sparkles } from 'lucide-react';
import type { PlayerStats, UserProfile } from '../types/game';

interface TopBarProps {
  user: UserProfile;
  stats: PlayerStats;
  accruedPassiveCredits: number;
  onClaimPassive: () => Promise<void>;
}

export const TopBar: React.FC<TopBarProps> = ({
  user,
  stats,
  accruedPassiveCredits,
  onClaimPassive,
}) => {
  const [regenCountdown, setRegenCountdown] = useState(stats.nextEnergyInSec);
  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    setRegenCountdown(stats.nextEnergyInSec);
  }, [stats.nextEnergyInSec]);

  useEffect(() => {
    if (regenCountdown <= 0) return;
    const timer = setInterval(() => {
      setRegenCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [regenCountdown > 0]);

  const xpPercent = Math.min(100, Math.round((user.xp / Math.max(1, user.xpToNextLevel)) * 100));
  const energyPercent = Math.min(100, Math.round((user.energy / Math.max(1, user.maxEnergy)) * 100));

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleClaim = async () => {
    if (claiming || accruedPassiveCredits <= 0) return;
    setClaiming(true);
    try {
      await onClaimPassive();
    } finally {
      setClaiming(false);
    }
  };

  return (
    <header className="shrink-0 px-3 pt-2 pb-2 border-b border-white/10 bg-[#090A0F]/90 backdrop-blur-md z-20">
      <div className="flex items-center justify-between gap-2">
        {/* Player identity + level */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`relative w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
              user.isVip
                ? 'bg-gradient-to-br from-[#FFB703]/30 to-[#9D4EDD]/30 border-2 border-[#FFB703] shadow-neon-gold text-[#FFB703]'
                : 'bg-gradient-to-br from-[#00F0FF]/20 to-[#9D4EDD]/20 border border-[#00F0FF]/40 text-[#00F0FF]'
            }`}
          >
            {user.firstName.slice(0, 1).toUpperCase()}
            <span className="absolute -bottom-1 -right-1 px-1 rounded bg-[#090A0F] border border-white/20 text-[10px] font-mono text-white">
              {user.level}
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <span className="text-sm font-bold truncate max-w-[115px]">
                {user.username ? `@${user.username}` : user.firstName}
              </span>
              {user.isVip && <Crown className="w-3.5 h-3.5 text-[#FFB703] shrink-0" />}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <div className="w-20 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#00F0FF] to-[#9D4EDD] transition-all duration-300"
                  style={{ width: `${xpPercent}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {user.xp}/{user.xpToNextLevel} XP
              </span>
            </div>
          </div>
        </div>

        {/* Credits + Passive Claim */}
        <div className="flex items-center gap-1.5 shrink-0">
          {accruedPassiveCredits > 0 && (
            <button
              onClick={handleClaim}
              disabled={claiming}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#00F0FF]/15 border border-[#00F0FF]/50 text-[#00F0FF] text-[11px] font-bold animate-pulse active:scale-95 transition"
              title="Забрать пассивный доход"
            >
              <Sparkles className="w-3 h-3" />+{accruedPassiveCredits}
            </button>
          )}
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl glass-panel border-[#FFB703]/30">
            <Coins className="w-4 h-4 text-[#FFB703]" />
            <span className="text-xs font-mono font-bold text-white">
              {user.credits.toLocaleString('ru-RU')}
            </span>
          </div>
        </div>
      </div>

      {/* Energy bar row */}
      <div className="mt-2 flex items-center gap-2">
        <div className="flex items-center gap-1 text-[#00F0FF] shrink-0">
          <Zap className="w-3.5 h-3.5 fill-[#00F0FF]" />
          <span className="text-xs font-mono font-bold">
            {user.energy}/{user.maxEnergy}
          </span>
        </div>
        <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#00F0FF] via-[#48CAE4] to-[#9D4EDD] transition-all duration-300"
            style={{ width: `${energyPercent}%` }}
          />
        </div>
        <span className="text-[10px] font-mono text-slate-400 shrink-0">
          {user.energy < user.maxEnergy && regenCountdown > 0
            ? `+1 через ${formatTimer(regenCountdown)}`
            : `+${user.passiveIncomePerHour}/ч`}
        </span>
      </div>
    </header>
  );
};
