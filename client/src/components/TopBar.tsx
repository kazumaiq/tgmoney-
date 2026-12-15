import { Coins, Zap, Plus, Hexagon } from 'lucide-react';
import type { PlayerStats, UserProfile } from '../types/game';
interface Props {
  user: UserProfile;
  stats: PlayerStats;
  accruedPassiveCredits: number;
  onClaimPassive: () => Promise<void>;
}
export function TopBar({ user, accruedPassiveCredits: pending, onClaimPassive }: Props) {
  return (
    <header className="hud">
      <div className="avatar">
        {user.photoUrl ? (
          <img src={user.photoUrl} alt="" />
        ) : (
          <>
            <Hexagon size={34} />
            <b>{(user.username || user.firstName)[0].toUpperCase()}</b>
          </>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-extrabold">
          {user.username || user.firstName} {user.isVip ? '👑' : ''}
        </div>
        <div className="level">
          LVL {user.level}
          <span title={user.xp + ' / ' + user.xpToNextLevel + ' XP'}>
            <i style={{ width: (user.xp / user.xpToNextLevel) * 100 + '%' }} />
          </span>
        </div>
      </div>
      <div className="energy">
        <Zap size={15} fill="currentColor" />
        {user.energy}
        <small>/{user.maxEnergy}</small>
      </div>
      <button
        aria-label={'Собрать доход ' + pending + ' CR'}
        title={user.passiveIncomePerHour + ' CR/ч'}
        onClick={onClaimPassive}
        className="credits"
      >
        <Coins size={16} />
        {user.credits.toLocaleString('ru-RU')}
        {pending > 0 && (
          <strong>
            <Plus size={11} />
            {pending}
          </strong>
        )}
      </button>
    </header>
  );
}
