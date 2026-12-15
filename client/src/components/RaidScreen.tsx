import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Clock,
  Copy,
  Send,
  Crosshair,
  Coins,
  Ticket,
  ChevronRight,
  Layers,
  HeartPulse,
  Lock,
  Swords,
  Users,
  Zap,
} from 'lucide-react';
import type { BossDTO, PlayerStats, RaidDTO, TrophyPayload, UserProfile } from '../types/game';
import { api } from '../lib/api';
import { hapticImpact, hapticNotification, openTelegramShareLink } from '../lib/telegram';
import { Portrait } from './Portrait';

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
      `⚡ Помоги добить босса ${raid.boss.name} в CYBER SYNDICATE! У тебя будет 1 бесплатный удар на 20% HP!`,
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
          : 'Ты ворвался в рейд! Доступен бесплатный удар на 20% HP!',
      );
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  const [choice, choose] = useState<number | null>(null);
  const [codeOpen, openCode] = useState(false);
  const busy = React.useRef(false);
  busy.current = attacking;
  useEffect(() => {
    if (!raid) return;
    let disposed = false;
    const poll = async () => {
      if (busy.current || document.hidden) return;
      try {
        const next = await api.getCurrentRaid(raid.id);
        if (disposed || busy.current) return;
        if (!next.raid) {
          onRaidUpdate(null);
          if (next.victory)
            onVictory({
              kind: 'BOSS_VICTORY',
              title: raid.boss.name,
              subtitle: raid.boss.title,
              svgType: raid.boss.svgType,
              rewardCredits: raid.boss.rewardCredits,
              rewardXp: raid.boss.rewardXp,
              droppedCard: next.victory.card,
            });
          else onNotify('Рейд завершён');
        } else if (next.raid.currentHp <= raid.currentHp) onRaidUpdate(next.raid);
      } catch {
        /* retry on the next tick */
      }
    };
    const timer = setInterval(poll, 3500);
    return () => {
      disposed = true;
      clearInterval(timer);
    };
  }, [raid?.id, raid?.currentHp]);
  const boss = raid?.boss || bosses.find((b) => b.levelOrder === choice) || currentBoss || bosses[0];
  if (!boss) return <p>Боссы ещё не загружены</p>;
  const hp = raid?.currentHp ?? boss.maxHp;
  const ally = raid?.canUseAllyStrike;
  const num = (n: number) => String(n).padStart(2, '0');
  return (
    <div className="battle">
      <div className="brand">
        <svg width="27" height="24" viewBox="0 0 27 24" fill="currentColor">
          <path d="M7 2h19l-4 5H10l-4 5 4 5h9l-2 4H7L0 12zM12 10h12l-3 4H9z" />
        </svg>
        <b>
          CYBER <em>SYNDICATE</em>
        </b>
        <button onClick={() => openCode(!codeOpen)}>
          <Ticket size={16} /> По коду
        </button>
      </div>
      {codeOpen && (
        <form className="code" onSubmit={handleJoinByCode}>
          <input
            autoFocus
            required
            maxLength={8}
            value={joinCodeInput}
            onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
            placeholder="Код рейда"
          />
          <button>Войти</button>
        </form>
      )}
      <section className="arena">
        <motion.div
          className="portrait"
          key={shakeKey}
          initial={shakeKey ? { scale: 1.09, x: 4, filter: 'brightness(1.8)' } : false}
          animate={{ scale: 1, x: 0, filter: 'brightness(1)' }}
          transition={{ duration: 0.21 }}
        >
          <Portrait order={boss.levelOrder} />
        </motion.div>
        <div className="arenaHead">
          <span>
            {boss.isElite ? 'ЭЛИТА' : 'БОСС'} &nbsp;{num(boss.levelOrder)} / {bosses.length}
          </span>
          <time>
            <Clock size={14} />
            {formatCountdown(raid ? remainingSec : boss.timeLimitSec)}
          </time>
        </div>
        <div className="bossInfo">
          <h1>{boss.name}</h1>
          <p>{boss.title}</p>
          <div className="health">
            <HeartPulse size={17} />
            {hp.toLocaleString('ru-RU')} <small>/ {boss.maxHp.toLocaleString('ru-RU')} HP</small>
            <b>{Math.ceil((hp / boss.maxHp) * 100)}%</b>
          </div>
          <div className="bar">
            <motion.div animate={{ width: (hp / boss.maxHp) * 100 + '%' }} />
          </div>
        </div>
        <AnimatePresence>
          {floatingNumbers.map((n) => (
            <motion.b
              key={n.id}
              className="absolute z-10"
              style={{
                left: n.x + '%',
                top: n.y + '%',
                color: n.isCrit ? '#ffcb43' : 'white',
                fontSize: n.isCrit ? 36 : 26,
                textShadow: '0 3px 7px black',
              }}
              initial={{ y: 15 }}
              animate={{ y: -54, opacity: 0 }}
              transition={{ duration: 0.95 }}
            >
              -{n.damage}
            </motion.b>
          ))}
        </AnimatePresence>
      </section>
      <div className="loot">
        <span>Награды</span>
        <b>
          <Coins size={16} />
          {boss.rewardCredits}
        </b>
        <b>+{boss.rewardXp} XP</b>
        <b>
          <Layers size={15} />
          {Math.round(boss.cardDropChance * 100)}%
        </b>
      </div>
      <button
        className="strike"
        disabled={attacking || starting || (!!raid && !remainingSec)}
        onClick={() => {
          if (raid) void handleAttack(ally);
          else {
            choose(null);
            void handleStartRaid(boss.levelOrder);
          }
        }}
      >
        <Swords size={24} />
        {!raid
          ? starting
            ? 'Запуск…'
            : 'Начать рейд'
          : !remainingSec
            ? 'Время вышло'
            : ally
              ? 'Удар союзника'
              : user.critBuffHitsLeft
                ? 'Крит ×5'
                : 'Атаковать'}
        {raid ? (
          <small>
            {ally ? (
              '20% HP'
            ) : (
              <>
                <Zap size={15} fill="currentColor" />5
              </>
            )}
          </small>
        ) : (
          <ChevronRight />
        )}
      </button>
      <div className="combat">
        <span>
          <Swords size={15} />
          Урон <b>{stats.totalDamage}</b>
        </span>
        <span>
          <Crosshair size={15} />
          Крит <b>{Math.round(stats.critChance * 100)}%</b>
        </span>
        {!raid && (
          <span>
            <Zap size={15} />
            Удар <b>5</b>
          </span>
        )}
      </div>
      {raid ? (
        <>
          <div className="invite">
            <button onClick={handleInviteFriends}>
              <Send size={17} />
              Пригласить в чат
            </button>
            <button aria-label="Копировать ссылку" onClick={handleCopyLink}>
              <Copy size={17} />
            </button>
          </div>
          <div className="helper">Каждый союзник может бесплатно снять 20% HP</div>
          <h2>
            <Users size={17} /> Отряд · {raid.participants.length}
            <small>{raid.inviteCode}</small>
          </h2>
          {raid.participants.map((p) => (
            <div key={p.userId} className="runner">
              <span>
                {p.username || p.firstName} {p.userId === user.id ? '· Вы' : ''}
              </span>
              <b>{p.damageDealt} урона</b>
            </div>
          ))}
        </>
      ) : (
        <>
          <h2>
            Маршрут рейда<small>СЕКТОР {num(Math.ceil(boss.levelOrder / 5))}</small>
          </h2>
          <div className="path">
            {bosses
              .slice(Math.floor((boss.levelOrder - 1) / 5) * 5, Math.ceil(boss.levelOrder / 5) * 5)
              .map((b) => (
                <button
                  key={b.id}
                  aria-label={b.name}
                  disabled={b.levelOrder > user.currentBossOrder}
                  className={boss.id === b.id ? 'selected' : ''}
                  onClick={() => choose(b.levelOrder)}
                >
                  <Portrait order={b.levelOrder} />
                  <span>
                    {num(b.levelOrder)}
                    {b.levelOrder > user.currentBossOrder && <Lock size={11} />}
                  </span>
                </button>
              ))}
          </div>
          {user.currentBossOrder > 5 && (
            <select
              className="bg-slate-900 p-2 rounded-xl w-full"
              value={boss.levelOrder}
              onChange={(e) => choose(Number(e.target.value))}
            >
              {bosses.slice(0, user.currentBossOrder).map((b) => (
                <option key={b.id} value={b.levelOrder}>
                  {b.levelOrder}. {b.name}
                </option>
              ))}
            </select>
          )}
        </>
      )}
    </div>
  );
};
