import type { PlayerStats, TrophyPayload, UserProfile } from '../types/game';

/**
 * Generates a 1080x1920 cyberpunk trophy poster on an offscreen <canvas>
 * uploaded before calling WebApp.shareToStory with the public media URL.
 */
export function generateStoryCardDataUrl(
  trophy: TrophyPayload,
  user: UserProfile,
  stats: PlayerStats,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const botUsername = import.meta.env.VITE_BOT_USERNAME || 'CyberSyndicateGameBot';
  const appName = import.meta.env.VITE_APP_NAME || 'play';
  const botLink = `t.me/${botUsername}/${appName}`;

  const isLegendary = trophy.kind === 'LEGENDARY_CARD' || trophy.rarity === 'LEGENDARY';
  const primaryAccent = isLegendary ? '#FFB703' : '#00F0FF';
  const secondaryAccent = '#9D4EDD';

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 1080, 1920);
  bgGrad.addColorStop(0, '#090A0F');
  bgGrad.addColorStop(0.5, '#111428');
  bgGrad.addColorStop(1, '#090A0F');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1080, 1920);

  // Subtle cyber grid
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.06)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 1080; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1920);
    ctx.stroke();
  }
  for (let y = 0; y <= 1920; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1080, y);
    ctx.stroke();
  }

  // Radial glow
  const glow = ctx.createRadialGradient(540, 760, 40, 540, 760, 540);
  glow.addColorStop(0, isLegendary ? 'rgba(255, 183, 3, 0.32)' : 'rgba(0, 240, 255, 0.28)');
  glow.addColorStop(0.6, 'rgba(157, 78, 221, 0.14)');
  glow.addColorStop(1, 'rgba(9, 10, 15, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1080, 1920);

  // Outer neon frame
  ctx.strokeStyle = primaryAccent;
  ctx.lineWidth = 6;
  ctx.strokeRect(48, 48, 984, 1824);

  // Brand header
  ctx.fillStyle = '#00F0FF';
  ctx.font = 'bold 42px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⚡ CYBER SYNDICATE', 540, 155);

  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '600 28px Inter, system-ui, sans-serif';
  ctx.fillText(
    trophy.kind === 'LEGENDARY_CARD' ? 'ЛЕГЕНДАРНЫЙ ДРОП СИНДИКАТА' : 'БОСС УНИЧТОЖЕН',
    540,
    215,
  );

  // Central hexagonal emblem
  ctx.save();
  ctx.translate(540, 650);
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    const px = Math.cos(angle) * 240;
    const py = Math.sin(angle) * 240;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(17, 20, 32, 0.9)';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = primaryAccent;
  ctx.stroke();

  // Inner emblem ring
  ctx.beginPath();
  ctx.arc(0, 0, 150, 0, Math.PI * 2);
  ctx.strokeStyle = secondaryAccent;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = primaryAccent;
  ctx.font = 'bold 130px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(trophy.kind === 'LEGENDARY_CARD' ? '★' : '☠', 0, 10);
  ctx.restore();

  // Trophy Title
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 66px Inter, system-ui, sans-serif';
  ctx.fillText(trophy.title.toUpperCase().slice(0, 26), 540, 1030, 940);

  ctx.fillStyle = primaryAccent;
  ctx.font = '600 34px Inter, system-ui, sans-serif';
  ctx.fillText(trophy.subtitle.slice(0, 44), 540, 1095, 945);

  // Player & Stats glass card
  ctx.fillStyle = 'rgba(17, 20, 32, 0.85)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 3;
  ctx.fillRect(110, 1180, 860, 380);
  ctx.strokeRect(110, 1180, 860, 380);

  const playerLabel = user.username ? `@${user.username}` : user.firstName;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 46px Inter, system-ui, sans-serif';
  ctx.fillText(`ИГРОК: ${playerLabel}`, 540, 1265);

  // 3 stat columns
  const cols = [
    { label: 'УРОВЕНЬ', value: `LVL ${user.level}` },
    { label: 'УРОН / УДАР', value: `${stats.totalDamage}` },
    { label: 'КРИТ. ШАНС', value: `${Math.round(stats.critChance * 100)}%` },
  ];
  cols.forEach((c, idx) => {
    const cx = 255 + idx * 285;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 24px Inter, system-ui, sans-serif';
    ctx.fillText(c.label, cx, 1365);

    ctx.fillStyle = primaryAccent;
    ctx.font = 'bold 48px JetBrains Mono, monospace';
    ctx.fillText(c.value, cx, 1435);
  });

  if (trophy.rewardCredits) {
    ctx.fillStyle = '#FFB703';
    ctx.font = 'bold 34px Inter, system-ui, sans-serif';
    ctx.fillText(
      `НАГРАДА: +${trophy.rewardCredits.toLocaleString('ru-RU')} CR  •  +${trophy.rewardXp ?? 0} XP`,
      540,
      1520,
    );
  }

  // Footer CTA
  ctx.fillStyle = 'rgba(0, 240, 255, 0.15)';
  ctx.fillRect(160, 1650, 760, 120);
  ctx.strokeStyle = '#00F0FF';
  ctx.lineWidth = 3;
  ctx.strokeRect(160, 1650, 760, 120);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 36px Inter, system-ui, sans-serif';
  ctx.fillText('ПРИСОЕДИНЯЙСЯ К МОЕМУ РЕЙДУ!', 540, 1705);

  ctx.fillStyle = '#00F0FF';
  ctx.font = '600 30px JetBrains Mono, monospace';
  ctx.fillText(botLink, 540, 1750);

  return canvas.toDataURL('image/png');
}
