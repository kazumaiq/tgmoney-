import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Layers, ShoppingBag, Swords, Users } from 'lucide-react';
import { api } from './lib/api';
import { getStartParam, hapticImpact, initTelegramApp } from './lib/telegram';
import type {
  BossDTO,
  CardDTO,
  PlayerStats,
  RaidDTO,
  TrophyPayload,
  UserCardDTO,
  UserProfile,
} from './types/game';
import { TopBar } from './components/TopBar';
import { RaidScreen } from './components/RaidScreen';
import { ArsenalScreen } from './components/ArsenalScreen';
import { SyndicateScreen } from './components/SyndicateScreen';
import { ShopScreen } from './components/ShopScreen';
import { TrophyModal } from './components/TrophyModal';

type TabKey = 'raid' | 'arsenal' | 'syndicate' | 'shop';

const NAV_TABS: Array<{ key: TabKey; label: string; icon: React.FC<{ className?: string }> }> = [
  { key: 'raid', label: 'Рейд', icon: Swords },
  { key: 'arsenal', label: 'Арсенал', icon: Layers },
  { key: 'syndicate', label: 'Синдикат', icon: Users },
  { key: 'shop', label: 'Магазин', icon: ShoppingBag },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('raid');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [accruedPassive, setAccruedPassive] = useState(0);

  const [raid, setRaid] = useState<RaidDTO | null>(null);
  const [currentBoss, setCurrentBoss] = useState<BossDTO | null>(null);
  const [bosses, setBosses] = useState<BossDTO[]>([]);

  const [catalog, setCatalog] = useState<CardDTO[]>([]);
  const [ownedCards, setOwnedCards] = useState<UserCardDTO[]>([]);

  const [trophy, setTrophy] = useState<TrophyPayload | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const loadAllData = useCallback(async () => {
    try {
      const [profileRes, raidRes, cardsRes] = await Promise.all([
        api.getProfile(),
        api.getCurrentRaid(),
        api.getCards(),
      ]);

      setUser(profileRes.user);
      setStats(profileRes.stats);
      setAccruedPassive(profileRes.accruedPassiveCredits);

      setRaid(raidRes.raid);
      setCurrentBoss(raidRes.currentBoss);
      setBosses(raidRes.bosses);

      setCatalog(cardsRes.catalog);
      setOwnedCards(cardsRes.owned);
      setError(null);
    } catch (err) {
      setError((err as Error).message || 'Не удалось подключиться к серверу');
    } finally {
      setLoading(false);
    }
  }, []);

  const initialized = React.useRef(false);
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    initTelegramApp();

    const bootstrap = async () => {
      // Handle Telegram deep link ?startapp=raid_<inviteCode>
      const startParam = getStartParam();
      if (startParam && startParam.startsWith('raid_')) {
        try {
          const joined = await api.joinRaid(startParam);
          await loadAllData();
          setRaid(joined.raid);
          setUser(joined.user);
          setActiveTab('raid');
          notify(
            joined.referralBonusGranted
              ? 'Ты в рейде друга! +500 CR, +20 ⚡ и удар на 20% HP!'
              : 'Ты ворвался в рейд друга! Жми «Удар союзника»!',
          );
          return;
        } catch (err) {
          notify((err as Error).message);
        }
      }
      await loadAllData();
    };

    void bootstrap().then(() => {
      if (import.meta.env.VITE_REGISTER_BOT === 'true')
        void api.connectBot().catch(() => notify('Не удалось подключить бота. Открой игру повторно.'));
    });
  }, [loadAllData, notify]);

  useEffect(() => {
    if (!user) return;
    let stale = false;
    const timer = setTimeout(
      () =>
        api
          .getProfile()
          .then((p) => {
            if (!stale) {
              setUser(p.user);
              setStats(p.stats);
              setAccruedPassive(p.accruedPassiveCredits);
            }
          })
          .catch(() => {}),
      Math.min(60, stats?.nextEnergyInSec || 60) * 1000 + 300,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [user, stats]);
  const handleClaimPassive = async () => {
    try {
      const res = await api.claimPassive();
      hapticImpact('medium');
      setUser(res.user);
      setAccruedPassive(0);
      notify(`Получено +${res.claimed.toLocaleString('ru-RU')} CR пассивного дохода!`);
    } catch (err) {
      notify((err as Error).message);
    }
  };

  if (loading) {
    return (
      <div className="h-[100dvh] w-full cyber-bg-grid flex flex-col items-center justify-center p-6 text-center">
        <div className="w-14 h-14 rounded-2xl border-2 border-[#00F0FF] border-t-transparent animate-spin mb-4" />
        <div className="text-lg font-black tracking-widest text-white">CYBER SYNDICATE</div>
        <div className="text-xs font-mono text-[#00F0FF] mt-1">ИНИЦИАЛИЗАЦИЯ НЕЙРОСЕТИ...</div>
      </div>
    );
  }

  if (error || !user || !stats) {
    return (
      <div className="h-[100dvh] w-full cyber-bg-grid flex flex-col items-center justify-center p-6 text-center">
        <div className="rounded-2xl glass-panel p-5 max-w-xs border border-[#FF2A5F]/50">
          <div className="text-sm font-black text-[#FF2A5F] mb-1">ОШИБКА ПОДКЛЮЧЕНИЯ</div>
          <p className="text-xs text-slate-300 mb-4">{error || 'Нет данных профиля'}</p>
          <button
            onClick={() => {
              setLoading(true);
              void loadAllData();
            }}
            className="w-full py-2.5 rounded-xl bg-[#00F0FF] text-[#090A0F] font-bold text-xs"
          >
            Повторить
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full cyber-bg-grid flex flex-col overflow-hidden max-w-md mx-auto relative border-x border-white/5">
      {/* Fixed Top HUD */}
      <TopBar
        user={user}
        stats={stats}
        accruedPassiveCredits={accruedPassive}
        onClaimPassive={handleClaimPassive}
      />

      {/* Toast notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="absolute top-16 left-0 right-0 mx-auto z-40 max-w-xs w-[90%] px-3.5 py-2.5 rounded-xl bg-[#111420]/95 border border-[#00F0FF]/50 shadow-neon-cyan text-center text-xs font-bold text-white"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scrollable Active Screen Container */}
      <main key={activeTab} className="flex-1 overflow-y-auto px-4 pt-3 cyber-scroll">
        {activeTab === 'raid' && (
          <RaidScreen
            user={user}
            stats={stats}
            raid={raid}
            currentBoss={currentBoss}
            bosses={bosses}
            onRaidUpdate={setRaid}
            onUserUpdate={(nextUser, nextStats) => {
              setUser(nextUser);
              if (nextStats) setStats(nextStats);
            }}
            onVictory={(t) => {
              setTrophy(t);
              void loadAllData();
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'arsenal' && (
          <ArsenalScreen
            user={user}
            stats={stats}
            catalog={catalog}
            owned={ownedCards}
            onDataChange={(nextOwned, nextStats, nextUser) => {
              setOwnedCards(nextOwned);
              setStats(nextStats);
              if (nextUser) setUser(nextUser);
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'syndicate' && (
          <SyndicateScreen user={user} onUserUpdate={setUser} onNotify={notify} />
        )}

        {activeTab === 'shop' && (
          <ShopScreen
            onArsenal={() => setActiveTab('arsenal')}
            user={user}
            onUserUpdate={setUser}
            onRefreshAll={loadAllData}
            onLegendaryDrop={setTrophy}
            onNotify={notify}
          />
        )}
      </main>

      {/* Fixed Bottom Navigation with safe-area-inset-bottom */}
      <nav className="shrink-0 bg-[#090A0F]/95 backdrop-blur-lg border-t border-white/10 px-2 pt-1.5 safe-bottom z-20">
        <div className="grid grid-cols-4 gap-1">
          {NAV_TABS.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                onClick={() => {
                  hapticImpact('light');
                  setActiveTab(key);
                }}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition ${
                  active
                    ? 'activeTab text-[#00F0FF] border border-transparent'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-bold mt-0.5">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Trophy / Share-to-Stories Modal */}
      <TrophyModal
        trophy={trophy}
        user={user}
        stats={stats}
        onClose={() => setTrophy(null)}
        onNotify={notify}
      />
    </div>
  );
}
