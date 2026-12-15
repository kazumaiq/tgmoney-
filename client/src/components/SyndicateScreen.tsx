import { Portrait } from './Portrait';
import React, { useEffect, useState } from 'react';
import { Crown, LogOut, PlusCircle, Search, Shield, Trophy, Users } from 'lucide-react';
import type { ClanDTO, UserProfile } from '../types/game';
import { api } from '../lib/api';
import { hapticImpact, hapticNotification } from '../lib/telegram';

interface SyndicateScreenProps {
  user: UserProfile;
  onUserUpdate: (user: UserProfile) => void;
  onNotify: (msg: string) => void;
}

export const SyndicateScreen: React.FC<SyndicateScreenProps> = ({ user, onUserUpdate, onNotify }) => {
  const [myClan, setMyClan] = useState<ClanDTO | null>(null);
  const [leaderboard, setLeaderboard] = useState<ClanDTO[]>([]);
  const [searchResults, setSearchResults] = useState<ClanDTO[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [clanName, setClanName] = useState('');
  const [clanTag, setClanTag] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadClanData = async () => {
    setLoading(true);
    try {
      const [myRes, lbRes] = await Promise.all([api.getMyClan(), api.getClanLeaderboard()]);
      setMyClan(myRes.clan);
      setLeaderboard(lbRes.clans);
      setSearchResults(lbRes.clans);
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadClanData();
  }, [user.clanId]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.searchClans(searchQuery);
      setSearchResults(res.clans);
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  const handleCreateClan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    hapticImpact('medium');
    try {
      const res = await api.createClan(clanName, clanTag);
      setMyClan(res.clan);
      onUserUpdate(res.user);
      setClanName('');
      setClanTag('');
      hapticNotification('success');
      onNotify(`Синдикат [${res.clan.tag}] ${res.clan.name} создан!`);
      const lbRes = await api.getClanLeaderboard();
      setLeaderboard(lbRes.clans);
    } catch (err) {
      hapticNotification('error');
      onNotify((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleJoinClan = async (clanId: number) => {
    if (busy) return;
    setBusy(true);
    hapticImpact('medium');
    try {
      const res = await api.joinClan(clanId);
      setMyClan(res.clan);
      onUserUpdate(res.user);
      hapticNotification('success');
      onNotify(`Ты вступил в Синдикат [${res.clan.tag}] ${res.clan.name}!`);
    } catch (err) {
      hapticNotification('error');
      onNotify((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveClan = async () => {
    if (busy) return;
    setBusy(true);
    hapticImpact('light');
    try {
      const res = await api.leaveClan();
      setMyClan(null);
      if (res.user) onUserUpdate(res.user);
      onNotify('Ты покинул Синдикат');
      await loadClanData();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-xs font-mono text-slate-400">
        Подключение к сети Синдикатов...
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-4">
      <div className="pack">
        <Portrait order={16} />
        <h1>Синдикат</h1>
        <p>Собери отряд из 20 игроков</p>
      </div>
      {myClan ? (
        /* My Clan Dashboard */
        <div className="rounded-2xl glass-panel p-4 border border-[#9D4EDD]/50 shadow-neon-purple space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#9D4EDD]/30 border border-[#9D4EDD]/60 text-xs font-mono font-black text-[#00F0FF]">
                  [{myClan.tag}]
                </span>
                <h2 className="text-lg font-black text-white">{myClan.name}</h2>
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                ID: #{myClan.id} • Участников: {myClan.membersCount}/{myClan.maxMembers}
              </div>
            </div>
            <button
              onClick={handleLeaveClan}
              disabled={busy}
              className="p-2 rounded-xl bg-white/5 border border-white/10 text-slate-400 hover:text-[#FF2A5F] transition"
              title="Покинуть Синдикат"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl bg-[#090A0F]/60 border border-white/10 p-3 flex items-center justify-between">
            <span className="text-xs text-slate-300">Урон за неделю</span>
            <span className="text-base font-mono font-black text-[#00F0FF]">
              {myClan.totalWeeklyDamage.toLocaleString('ru-RU')} УР.
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#00F0FF]" />
              Участники и вклад урона
            </div>
            {myClan.members?.map((m) => (
              <div
                key={m.id}
                className={`flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04] border ${
                  m.isVip
                    ? 'border-[#FFB703]/60 shadow-[0_0_10px_rgba(255,183,3,0.18)]'
                    : 'border-white/5'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-bold text-white truncate">
                    {m.username ? `@${m.username}` : m.firstName}
                  </span>
                  {m.isVip && <Crown className="w-3.5 h-3.5 text-[#FFB703] shrink-0" />}
                  {m.isOwner && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#9D4EDD]/30 text-[#C77DFF]">
                      ГЛАВА
                    </span>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-mono font-bold text-[#00F0FF]">
                    {m.damageContribution.toLocaleString('ru-RU')} УР.
                  </div>
                  <div className="text-[10px] text-slate-400">LVL {m.level}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* Create or Search Syndicate */
        <>
          <form
            onSubmit={handleCreateClan}
            className="rounded-2xl glass-panel p-4 border border-[#00F0FF]/30 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-black text-white flex items-center gap-1.5">
                <PlusCircle className="w-4 h-4 text-[#00F0FF]" />
                Основать Синдикат
              </div>
              <span className="text-[11px] font-mono font-bold text-[#FFB703]">2 000 CR</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={clanName}
                onChange={(e) => setClanName(e.target.value)}
                placeholder="Название клана"
                maxLength={24}
                required
                className="col-span-2 px-3 py-2 rounded-xl bg-[#090A0F]/80 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
              />
              <input
                type="text"
                value={clanTag}
                onChange={(e) => setClanTag(e.target.value.toUpperCase().slice(0, 4))}
                placeholder="ТЕГ (4)"
                minLength={4}
                maxLength={4}
                pattern="[A-Z0-9]{4}"
                required
                className="px-3 py-2 rounded-xl bg-[#090A0F]/80 border border-white/15 text-xs font-mono uppercase text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
              />
            </div>

            <button
              type="submit"
              disabled={busy || user.credits < 2000}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#9D4EDD] text-[#090A0F] font-extrabold text-xs disabled:opacity-40 active:scale-95 transition"
            >
              {user.credits < 2000 ? 'Нужно 2 000 кредитов' : 'Создать Синдикат (-2 000 CR)'}
            </button>
          </form>

          {/* Search clans */}
          <div className="rounded-2xl glass-panel p-3.5 space-y-2.5">
            <form onSubmit={handleSearch} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Поиск по названию, тегу или ID..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#090A0F]/80 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-white/10 text-xs font-bold text-white"
              >
                Найти
              </button>
            </form>

            {searchResults.length > 0 && (
              <div className="space-y-1.5">
                {searchResults.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04] border border-white/5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        <span className="text-[#00F0FF] font-mono mr-1">[{c.tag}]</span>
                        {c.name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {c.membersCount}/{c.maxMembers} уч. •{' '}
                        {c.totalWeeklyDamage.toLocaleString('ru-RU')} ур.
                      </div>
                    </div>
                    <button
                      onClick={() => handleJoinClan(c.id)}
                      disabled={busy || c.membersCount >= c.maxMembers}
                      className="px-3 py-1.5 rounded-lg bg-[#00F0FF]/20 border border-[#00F0FF]/50 text-[#00F0FF] text-[11px] font-bold active:scale-95 transition disabled:opacity-40"
                    >
                      Вступить
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Top-10 Server Clan Leaderboard */}
      <div className="rounded-2xl glass-panel p-3.5">
        <div className="text-xs font-bold text-white flex items-center gap-1.5 mb-2.5">
          <Trophy className="w-4 h-4 text-[#FFB703]" />
          Топ-10 Синдикатов сервера (неделя)
        </div>
        {leaderboard.length === 0 ? (
          <div className="text-center py-4 text-xs text-slate-400">
            Пока нет созданных Синдикатов. Стань первым основателем!
          </div>
        ) : (
          <div className="space-y-1.5">
            {leaderboard.map((c, idx) => (
              <div
                key={c.id}
                className={`flex items-center justify-between px-3 py-2 rounded-xl border ${
                  idx === 0 ? 'bg-[#FFB703]/10 border-[#FFB703]/45' : 'bg-white/[0.03] border-white/5'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`text-xs font-mono font-black w-5 ${
                      idx === 0 ? 'text-[#FFB703]' : 'text-slate-400'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <Shield className="w-3.5 h-3.5 text-[#9D4EDD] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      <span className="text-[#00F0FF] font-mono mr-1">[{c.tag}]</span>
                      {c.name}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {c.membersCount}/{c.maxMembers} бойцов
                    </div>
                  </div>
                </div>
                <div className="text-xs font-mono font-bold text-[#FFB703] shrink-0">
                  {c.totalWeeklyDamage.toLocaleString('ru-RU')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
