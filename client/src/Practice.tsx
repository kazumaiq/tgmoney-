import { useState } from 'react';
import { motion } from 'framer-motion';
import { Swords, HeartPulse, ChevronRight, Trophy, RotateCcw, Send } from 'lucide-react';
import { BOSSES_DATA as stages } from '../../shared/bosses';
import { Portrait } from './components/Portrait';
import { hapticImpact } from './lib/telegram';

const key = 'cyber-syndicate-training-v1';
function initial() {
  try {
    const n = Number(localStorage.getItem(key));
    if (Number.isInteger(n) && n >= 0 && n < stages.length) return n;
  } catch {}
  return 0;
}
export function Practice() {
  const [stage, setStage] = useState(initial);
  const [unlocked, setUnlocked] = useState(stage);
  const [damage, deal] = useState(0);
  const [hit, show] = useState({ amount: 0, crit: false });
  const boss = stages[stage];
  const max = Number(boss.maxHp);
  const hp = Math.max(0, max - damage);
  const base = Math.ceil(max / (boss.isElite ? 18 : 10));
  const first = Math.floor(stage / 5) * 5;
  const bot = import.meta.env.VITE_BOT_USERNAME;
  const ready = bot && import.meta.env.VITE_PRACTICE_ONLY !== 'true';
  function select(i: number) {
    setStage(i);
    deal(0);
    show({ amount: 0, crit: false });
  }
  function strike() {
    if (!hp) {
      select((stage + 1) % stages.length);
      return;
    }
    const crit = Math.random() < 0.18;
    const amount = Math.min(hp, Math.round(base * (crit ? 2.2 : 1)));
    hapticImpact(crit ? 'heavy' : 'light');
    deal(damage + amount);
    show({ amount, crit });
    if (amount === hp) {
      const next = Math.max(unlocked, Math.min(stage + 1, 14));
      setUnlocked(next);
      try {
        localStorage.setItem(key, String(next));
      } catch {}
    }
  }
  return (
    <main className="cyber-bg-grid h-[100dvh] max-w-md mx-auto px-4 py-5 overflow-y-auto cyber-scroll safe-bottom">
      <div className="battle">
        <div className="brand">
          <svg width="27" height="24" viewBox="0 0 27 24" fill="currentColor">
            <path d="M7 2h19l-4 5H10l-4 5 4 5h9l-2 4H7L0 12zM12 10h12l-3 4H9z" />
          </svg>
          <b>
            CYBER <em>SYNDICATE</em>
          </b>
          <button aria-label="Повторить бой" onClick={() => select(stage)}>
            <RotateCcw size={15} />
            Тренировка
          </button>
        </div>
        <section className="arena">
          <motion.div
            key={damage}
            className="portrait"
            initial={damage ? { scale: 1.08, filter: 'brightness(1.8)' } : false}
            animate={{ scale: 1, filter: 'brightness(1)' }}
          >
            <Portrait order={stage + 1} />
          </motion.div>
          <div className="arenaHead">
            <span>
              {boss.isElite ? 'ЭЛИТА' : 'БОСС'} · {String(stage + 1).padStart(2, '0')} / 15
            </span>
            <time>
              <Trophy size={14} />
              {hp ? 'Соло' : 'Победа'}
            </time>
          </div>
          {damage > 0 && (
            <motion.b
              key={'d' + damage}
              className="absolute left-[42%] top-[38%] text-4xl"
              style={{ color: hit.crit ? '#ffbf28' : 'white', textShadow: '0 2px 5px #000' }}
              animate={{ opacity: 0, y: -60 }}
              transition={{ duration: 0.75 }}
            >
              -{hit.amount}
            </motion.b>
          )}
          <div className="bossInfo">
            <h1>{boss.name}</h1>
            <p>{hp ? boss.title : 'Босс повержен'}</p>
            <div className="health">
              <HeartPulse size={17} />
              {hp}
              <small>/ {max} HP</small>
              <b>{Math.ceil((hp / max) * 100)}%</b>
            </div>
            <div className="bar">
              <motion.div animate={{ width: (hp / max) * 100 + '%' }} />
            </div>
          </div>
        </section>
        <div className="combat">
          <span>
            <Swords size={16} /> Урон <b>{base}</b>
          </span>
          <span>
            Крит <b>18%</b>
          </span>
          <span>
            Множитель <b>×2.2</b>
          </span>
        </div>
        <button className="strike" onClick={strike}>
          {hp ? (
            <>
              <Swords /> Атаковать
            </>
          ) : (
            <>
              {stage === 14 ? 'Сыграть снова' : 'Следующий босс'}
              <ChevronRight />
            </>
          )}
        </button>
        <div className="mt-6">
          <h2>
            Маршрут рейда<small>СЕКТОР 0{1 + first / 5}</small>
          </h2>
        </div>
        <div className="path">
          {stages.slice(first, first + 5).map((b) => (
            <button
              key={b.levelOrder}
              disabled={b.levelOrder > unlocked + 1}
              onClick={() => select(b.levelOrder - 1)}
              className={b === boss ? 'selected' : ''}
            >
              <Portrait order={b.levelOrder} />
              <span>{String(b.levelOrder).padStart(2, '0')}</span>
            </button>
          ))}
        </div>
        <div className="helper">
          Тренировка сохраняется в этом браузере. <br />В основной игре у тебя отдельный прогресс.
        </div>
        {ready && (
          <a
            className="flex justify-center gap-2 text-cyan-300 font-bold py-3"
            href={'https://t.me/' + bot + '/' + (import.meta.env.VITE_APP_NAME || 'play')}
          >
            <Send size={19} /> Открыть игру в Telegram
          </a>
        )}
      </div>
    </main>
  );
}
