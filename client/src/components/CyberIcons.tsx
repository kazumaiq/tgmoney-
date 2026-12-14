import React from 'react';
import type { CardRarity, CardSlot } from '../types/game';

export const RARITY_STYLE: Record<
  CardRarity,
  { label: string; border: string; text: string; bg: string; glow: string; hex: string }
> = {
  COMMON: {
    label: 'ОБЫЧНАЯ',
    border: 'border-slate-500/40',
    text: 'text-slate-300',
    bg: 'bg-slate-500/15',
    glow: '',
    hex: '#94A3B8',
  },
  RARE: {
    label: 'РЕДКАЯ',
    border: 'border-[#00F0FF]/50',
    text: 'text-[#00F0FF]',
    bg: 'bg-[#00F0FF]/15',
    glow: 'shadow-neon-cyan',
    hex: '#00F0FF',
  },
  EPIC: {
    label: 'ЭПИЧЕСКАЯ',
    border: 'border-[#9D4EDD]/60',
    text: 'text-[#C77DFF]',
    bg: 'bg-[#9D4EDD]/20',
    glow: 'shadow-neon-purple',
    hex: '#9D4EDD',
  },
  LEGENDARY: {
    label: 'ЛЕГЕНДАРНАЯ',
    border: 'border-[#FFB703]/70',
    text: 'text-[#FFB703]',
    bg: 'bg-[#FFB703]/20',
    glow: 'shadow-neon-gold',
    hex: '#FFB703',
  },
};

export const SLOT_LABEL: Record<CardSlot, string> = {
  WEAPON: 'Оружие',
  ARMOR: 'Броня',
  GADGET: 'Гаджет',
  DRONE: 'Дрон',
};

export const CardSvgArt: React.FC<{
  svgType: string;
  rarity: CardRarity;
  className?: string;
}> = ({ svgType, rarity, className = 'w-12 h-12' }) => {
  const color = RARITY_STYLE[rarity].hex;

  if (svgType.startsWith('weapon_')) {
    const isBlade = svgType.includes('katana') || svgType.includes('blade');
    const isHeavy = svgType.includes('railgun') || svgType.includes('smg');
    return (
      <svg viewBox="0 0 64 64" className={className} fill="none">
        <defs>
          <linearGradient id={`g-${svgType}`} x1="0" y1="0" x2="64" y2="64">
            <stop offset="0%" stopColor={color} />
            <stop offset="100%" stopColor="#9D4EDD" />
          </linearGradient>
        </defs>
        <rect x="6" y="6" width="52" height="52" rx="14" fill="rgba(9,10,15,0.65)" stroke={color} strokeOpacity="0.35" />
        {isBlade ? (
          <>
            <path d="M16 48L46 14L50 18L24 48L16 48Z" fill={`url(#g-${svgType})`} />
            <path d="M14 42L22 50" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
            <circle cx="46" cy="18" r="2.5" fill="#fff" />
          </>
        ) : isHeavy ? (
          <>
            <rect x="12" y="24" width="38" height="12" rx="3" fill={`url(#g-${svgType})`} />
            <rect x="18" y="36" width="8" height="12" rx="2" fill={color} fillOpacity="0.8" />
            <path d="M50 28H56M50 32H54" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="20" y="27" width="18" height="3" rx="1.5" fill="#090A0F" />
          </>
        ) : (
          <>
            <path d="M16 24H44V34H30L24 46H17L21 34H16V24Z" fill={`url(#g-${svgType})`} />
            <circle cx="48" cy="29" r="3" fill="#fff" />
          </>
        )}
      </svg>
    );
  }

  if (svgType.startsWith('armor_')) {
    return (
      <svg viewBox="0 0 64 64" className={className} fill="none">
        <rect x="6" y="6" width="52" height="52" rx="14" fill="rgba(9,10,15,0.65)" stroke={color} strokeOpacity="0.35" />
        <path
          d="M32 14L48 20V34C48 43 40.5 49 32 52C23.5 49 16 43 16 34V20L32 14Z"
          fill={color}
          fillOpacity="0.22"
          stroke={color}
          strokeWidth="2.8"
        />
        <path d="M32 22V44M23 30H41" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (svgType.startsWith('gadget_')) {
    return (
      <svg viewBox="0 0 64 64" className={className} fill="none">
        <rect x="6" y="6" width="52" height="52" rx="14" fill="rgba(9,10,15,0.65)" stroke={color} strokeOpacity="0.35" />
        <rect x="18" y="18" width="28" height="28" rx="6" fill={color} fillOpacity="0.2" stroke={color} strokeWidth="2.6" />
        <circle cx="32" cy="32" r="6" fill={color} />
        <path d="M32 12V18M32 46V52M12 32H18M46 32H52" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  // DRONE
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none">
      <rect x="6" y="6" width="52" height="52" rx="14" fill="rgba(9,10,15,0.65)" stroke={color} strokeOpacity="0.35" />
      <circle cx="32" cy="32" r="10" fill={color} fillOpacity="0.25" stroke={color} strokeWidth="2.6" />
      <circle cx="32" cy="32" r="4" fill="#fff" />
      <path d="M16 20L24 26M48 20L40 26M16 44L24 38M48 44L40 38" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="15" cy="19" r="3" fill={color} />
      <circle cx="49" cy="19" r="3" fill={color} />
      <circle cx="15" cy="45" r="3" fill={color} />
      <circle cx="49" cy="45" r="3" fill={color} />
    </svg>
  );
};

export const BossSvgArt: React.FC<{
  svgType: string;
  isElite: boolean;
  className?: string;
}> = ({ svgType, isElite, className = 'w-36 h-36' }) => {
  const accent = isElite ? '#FFB703' : '#00F0FF';
  const secondary = isElite ? '#FF2A5F' : '#9D4EDD';

  // Deterministic variation from svgType
  const seed = svgType.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const variant = seed % 3;

  return (
    <svg viewBox="0 0 160 160" className={className} fill="none">
      <defs>
        <radialGradient id={`boss-glow-${svgType}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.38" />
          <stop offset="70%" stopColor={secondary} stopOpacity="0.12" />
          <stop offset="100%" stopColor="#090A0F" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="80" cy="80" r="74" fill={`url(#boss-glow-${svgType})`} />

      {/* Outer cyber ring */}
      <circle
        cx="80"
        cy="80"
        r="62"
        stroke={accent}
        strokeOpacity="0.45"
        strokeWidth="2"
        strokeDasharray="10 6"
      />

      {/* Elite crown */}
      {isElite && (
        <path
          d="M52 28L62 16L80 26L98 16L108 28L102 38H58L52 28Z"
          fill="#FFB703"
          fillOpacity="0.9"
        />
      )}

      {/* Main Boss Chassis */}
      {variant === 0 && (
        <>
          <polygon
            points="80,32 122,56 114,114 80,132 46,114 38,56"
            fill="#111420"
            stroke={accent}
            strokeWidth="3.2"
          />
          <path d="M54 70H106L98 86H62L54 70Z" fill={secondary} fillOpacity="0.85" />
          <circle cx="68" cy="78" r="4" fill="#fff" />
          <circle cx="92" cy="78" r="4" fill="#fff" />
          <path d="M64 104H96M70 112H90" stroke={accent} strokeWidth="3" strokeLinecap="round" />
        </>
      )}

      {variant === 1 && (
        <>
          <rect
            x="40"
            y="40"
            width="80"
            height="80"
            rx="18"
            fill="#111420"
            stroke={accent}
            strokeWidth="3.2"
          />
          <circle cx="80" cy="76" r="22" fill={secondary} fillOpacity="0.3" stroke={accent} strokeWidth="2.5" />
          <circle cx="80" cy="76" r="9" fill={accent} />
          <circle cx="80" cy="76" r="3.5" fill="#fff" />
          <path d="M26 62L40 68M26 96L40 90M134 62L120 68M134 96L120 90" stroke={secondary} strokeWidth="3.5" strokeLinecap="round" />
        </>
      )}

      {variant === 2 && (
        <>
          <path
            d="M80 28L126 78L108 124H52L34 78L80 28Z"
            fill="#111420"
            stroke={accent}
            strokeWidth="3.2"
          />
          <polygon points="80,52 104,78 80,104 56,78" fill={secondary} fillOpacity="0.45" stroke={accent} strokeWidth="2" />
          <path d="M64 78H96" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="80" cy="78" r="5" fill={accent} />
        </>
      )}
    </svg>
  );
};
