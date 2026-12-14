export type CardSlot = 'WEAPON' | 'ARMOR' | 'GADGET' | 'DRONE';
export type CardRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
export type RaidStatus = 'ACTIVE' | 'WON' | 'EXPIRED';

export interface UserProfile {
  id: number;
  telegramId: string;
  username: string | null;
  firstName: string;
  photoUrl: string | null;
  level: number;
  xp: number;
  xpToNextLevel: number;
  currentBossOrder: number;
  energy: number;
  maxEnergy: number;
  energyUpdatedAt: string;
  credits: number;
  passiveIncomePerHour: number;
  basePassiveIncomePerHour: number;
  lastPassiveClaimAt: string;
  vipUntil: string | null;
  isVip: boolean;
  starterPackBought: boolean;
  critBuffHitsLeft: number;
  adsWatchedToday: number;
  lastAdResetDate: string;
  referrerId: string | null;
  clanId: number | null;
  createdAt: string;
}

export interface PlayerStats {
  baseDamage: number;
  cardsDps: number;
  totalDamage: number;
  critChance: number;
  critMultiplier: number;
  nextEnergyInSec: number;
}

export interface CardDTO {
  id: number;
  slug: string;
  name: string;
  slot: CardSlot;
  rarity: CardRarity;
  baseDps: number;
  baseCritChance: number;
  baseUpgradeCost: number;
  svgType: string;
}

export interface UserCardDTO {
  id: number;
  cardId: number;
  level: number;
  copies: number;
  requiredCopies: number;
  isEquipped: boolean;
  currentDps: number;
  nextLevelDps: number;
  upgradeCost: number;
  card: CardDTO;
}

export interface BossDTO {
  id: number;
  levelOrder: number;
  name: string;
  title: string;
  isElite: boolean;
  maxHp: number;
  timeLimitSec: number;
  rewardCredits: number;
  rewardXp: number;
  cardDropChance: number;
  svgType: string;
}

export interface RaidParticipantDTO {
  userId: number;
  telegramId: string;
  username: string | null;
  firstName: string;
  level: number;
  isVip: boolean;
  damageDealt: number;
  hitsCount: number;
  freeAllyStrikeUsed: boolean;
  isCreator: boolean;
}

export interface RaidDTO {
  id: string;
  inviteCode: string;
  inviteLink: string;
  status: RaidStatus;
  currentHp: number;
  maxHp: number;
  expiresAt: string;
  remainingSec: number;
  createdAt: string;
  creatorId: number;
  creatorName: string;
  boss: BossDTO;
  canUseAllyStrike: boolean;
  allyStrikeDamage: number;
  participants: RaidParticipantDTO[];
}

export interface ClanMemberDTO {
  id: number;
  username: string | null;
  firstName: string;
  level: number;
  isVip: boolean;
  isOwner: boolean;
  damageContribution: number;
}

export interface ClanDTO {
  id: number;
  name: string;
  tag: string;
  ownerId: number;
  totalWeeklyDamage: number;
  maxMembers: number;
  membersCount: number;
  createdAt: string;
  members?: ClanMemberDTO[];
}

export interface ShopItemDTO {
  slug: string;
  title: string;
  description: string;
  starsAmount: number;
  oneTime?: boolean;
  badge?: string;
}

export interface TrophyPayload {
  kind: 'BOSS_VICTORY' | 'LEGENDARY_CARD';
  title: string;
  subtitle: string;
  rarity?: CardRarity;
  svgType: string;
  rewardCredits?: number;
  rewardXp?: number;
  leveledUp?: number;
  droppedCard?: CardDTO | null;
}
