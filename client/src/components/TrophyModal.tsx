import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Share2, Trophy, X, Sparkles } from 'lucide-react';
import type { PlayerStats, TrophyPayload, UserProfile } from '../types/game';
import { generateStoryCardDataUrl } from '../lib/storyCanvas';
import { api } from '../lib/api';
import { canShareToStory, hapticNotification, shareStoryToTelegram } from '../lib/telegram';
import { RARITY_STYLE } from './CyberIcons';

interface TrophyModalProps {
  trophy: TrophyPayload | null;
  user: UserProfile;
  stats: PlayerStats;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const TrophyModal: React.FC<TrophyModalProps> = ({
  trophy,
  user,
  stats,
  onClose,
  onNotify,
}) => {
  const storyDataUrl = useMemo(() => {
    if (!trophy) return '';
    return generateStoryCardDataUrl(trophy, user, stats);
  }, [trophy, user, stats]);

  const [sharing, setSharing] = useState(false);

  const handleShare = async () => {
    if (!trophy || !storyDataUrl || sharing) return;
    hapticNotification('success');
    const botUsername = import.meta.env.VITE_BOT_USERNAME || 'CyberSyndicateGameBot';
    const appName = import.meta.env.VITE_APP_NAME || 'play';
    const botLink = `https://t.me/${botUsername}/${appName}`;

    setSharing(true);
    try {
      let mediaUrl: string | null = null;
      if (canShareToStory()) {
        const uploaded = await api.uploadStory(storyDataUrl);
        mediaUrl = uploaded.url;
      }
      const res = shareStoryToTelegram(mediaUrl, storyDataUrl, 'Присоединяйся к моему рейду!', botLink);
      if (res === 'fallback_download') {
        onNotify('Карточка 1080×1920 сохранена (в Telegram откроется редактор Stories)');
      } else {
        onNotify('Открыт редактор Telegram Stories!');
      }
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSharing(false);
    }
  };

  return (
    <AnimatePresence>
      {trophy && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
        >
          <motion.div
            initial={{ scale: 0.85, y: 24 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="w-full max-w-sm rounded-2xl glass-panel border border-[#FFB703]/50 shadow-neon-gold p-4 relative overflow-hidden"
          >
            <button
              onClick={onClose}
              className="absolute top-3 right-3 p-1.5 rounded-lg bg-white/10 text-slate-300 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-2xl bg-[#FFB703]/20 border border-[#FFB703]/60 flex items-center justify-center mb-2">
                {trophy.kind === 'LEGENDARY_CARD' ? (
                  <Sparkles className="w-6 h-6 text-[#FFB703]" />
                ) : (
                  <Trophy className="w-6 h-6 text-[#FFB703]" />
                )}
              </div>

              <span className="text-[11px] font-mono tracking-widest text-[#00F0FF] uppercase">
                {trophy.kind === 'LEGENDARY_CARD' ? 'ЛЕГЕНДАРНАЯ НАХОДКА' : 'ПОБЕДА В РЕЙДЕ'}
              </span>
              <h3 className="text-xl font-black text-white mt-0.5">{trophy.title}</h3>
              <p className="text-xs text-slate-300 mt-0.5">{trophy.subtitle}</p>

              {/* Rewards summary */}
              {(trophy.rewardCredits || trophy.droppedCard) && (
                <div className="w-full mt-3 p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                  {trophy.rewardCredits && (
                    <div className="flex items-center justify-center gap-4 text-xs font-mono font-bold">
                      <span className="text-[#FFB703]">
                        +{trophy.rewardCredits.toLocaleString('ru-RU')} CR
                      </span>
                      <span className="text-[#00F0FF]">+{trophy.rewardXp} XP</span>
                      {trophy.leveledUp && trophy.leveledUp > 0 && (
                        <span className="text-[#C77DFF]">LVL UP!</span>
                      )}
                    </div>
                  )}
                  {trophy.droppedCard && (
                    <div className="text-xs">
                      <span className="text-slate-400">Дроп карты: </span>
                      <span className={`font-bold ${RARITY_STYLE[trophy.droppedCard.rarity].text}`}>
                        {trophy.droppedCard.name}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Generated 1080x1920 Stories Poster Preview */}
              {storyDataUrl && (
                <div className="mt-3 w-36 aspect-[9/16] rounded-xl overflow-hidden border border-white/20 shadow-lg">
                  <img
                    src={storyDataUrl}
                    alt="Story trophy preview"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <button
                onClick={handleShare}
                disabled={sharing}
                className="mt-4 w-full py-3 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#9D4EDD] text-[#090A0F] font-extrabold text-sm flex items-center justify-center gap-2 shadow-neon-cyan active:scale-95 transition disabled:opacity-60"
              >
                <Share2 className="w-4 h-4" />
                {sharing ? 'Подготовка...' : 'Поделиться в Stories'}
              </button>

              <button
                onClick={onClose}
                className="mt-2 w-full py-2 rounded-xl bg-white/5 text-slate-300 text-xs font-semibold hover:bg-white/10 transition"
              >
                Продолжить
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
