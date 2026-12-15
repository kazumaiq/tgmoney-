import { getAuthHeader } from './telegram';
import type {
  BossDTO,
  CardDTO,
  ClanDTO,
  PlayerStats,
  RaidDTO,
  ShopItemDTO,
  UserCardDTO,
  UserProfile,
} from '../types/game';

const API_BASE = import.meta.env.VITE_API_URL || '';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const auth = getAuthHeader();
  if (auth) {
    headers.set('Authorization', auth);
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Ошибка запроса (${res.status})`);
  }
  return data as T;
}

export const api = {
  connectBot:()=>request('/api/bot/connect',{method:'POST'}),
  getProfile: () =>
    request<{
      user: UserProfile;
      stats: PlayerStats;
      accruedPassiveCredits: number;
      equippedCards: UserCardDTO[];
      clan: { id: number; name: string; tag: string; totalWeeklyDamage: number } | null;
    }>('/api/profile'),

  claimPassive: () =>
    request<{ claimed: number; user: UserProfile }>('/api/profile/claim-passive', {
      method: 'POST',
    }),

  getCurrentRaid: (id?: string) =>
    request<{
      raid: RaidDTO | null;
      currentBoss: BossDTO | null;
      bosses: BossDTO[];
      victory: { card: CardDTO | null } | null;
    }>('/api/raids/current' + (id ? '?id=' + encodeURIComponent(id) : '')),

  startRaid: (bossOrder?: number) =>
    request<{ raid: RaidDTO }>('/api/raids/start', {
      method: 'POST',
      body: JSON.stringify(bossOrder ? { bossOrder } : {}),
    }),

  joinRaid: (startParam: string) =>
    request<{
      raid: RaidDTO;
      user: UserProfile;
      referralBonusGranted: boolean;
    }>('/api/raids/join', {
      method: 'POST',
      body: JSON.stringify({ startParam }),
    }),

  attackRaid: (raidId: string, useAllyStrike = false) =>
    request<{
      hit: {
        damage: number;
        isCrit: boolean;
        isMegaCrit: boolean;
        isAllyStrike: boolean;
        energySpent: number;
      };
      raid: RaidDTO;
      user: UserProfile;
      stats: PlayerStats;
      victory: {
        rewardCredits: number;
        rewardXp: number;
        leveledUp: number;
        newLevel: number;
        droppedCard: {
          isNew: boolean;
          card: CardDTO;
          userCard: UserCardDTO;
        } | null;
        boss: BossDTO;
      } | null;
    }>(`/api/raids/${raidId}/attack`, {
      method: 'POST',
      body: JSON.stringify({ useAllyStrike }),
    }),

  getCards: () =>
    request<{
      catalog: CardDTO[];
      owned: UserCardDTO[];
      stats: PlayerStats;
      user: UserProfile;
    }>('/api/cards'),

  equipCard: (cardId: number) =>
    request<{
      owned: UserCardDTO[];
      stats: PlayerStats;
    }>(`/api/cards/${cardId}/equip`, { method: 'POST' }),

  upgradeCard: (cardId: number) =>
    request<{
      upgradedCard: UserCardDTO;
      owned: UserCardDTO[];
      user: UserProfile;
      stats: PlayerStats;
    }>(`/api/cards/${cardId}/upgrade`, { method: 'POST' }),

  getMyClan: () => request<{ clan: ClanDTO | null }>('/api/clans/my'),

  getClanLeaderboard: () => request<{ clans: ClanDTO[] }>('/api/clans/leaderboard'),

  searchClans: (q: string) =>
    request<{ clans: ClanDTO[] }>(`/api/clans/search?q=${encodeURIComponent(q)}`),

  createClan: (name: string, tag: string) =>
    request<{ clan: ClanDTO; user: UserProfile }>('/api/clans/create', {
      method: 'POST',
      body: JSON.stringify({ name, tag }),
    }),

  joinClan: (clanId: number) =>
    request<{ clan: ClanDTO; user: UserProfile }>(`/api/clans/${clanId}/join`, {
      method: 'POST',
    }),

  leaveClan: () =>
    request<{ left: boolean; user?: UserProfile }>('/api/clans/leave', {
      method: 'POST',
    }),

  getShopItems: () =>
    request<{
      items: ShopItemDTO[];
      starterPackBought: boolean;
      isVip: boolean;
      vipUntil: string | null;
      adsWatchedToday: number;
      adsLimit: number;
      adRewardEnergy: number;
      devMockPayments: boolean;
    }>('/api/shop/items'),

  order: (id: number) => request<{ status: string; card: CardDTO | null }>('/api/shop/orders/' + id),
  createInvoice: (itemSlug: string) =>
    request<{
      transactionId: number;
      invoiceUrl: string | null;
      devMockPayload?: string;
      item: ShopItemDTO;
    }>('/api/shop/create-invoice', {
      method: 'POST',
      body: JSON.stringify({ itemSlug }),
    }),

  confirmDevInvoice: (payload: string) =>
    request<{
      ok: boolean;
      result: {
        alreadyPaid: boolean;
        itemSlug: string;
        grantedCredits?: number;
        grantedEnergy?: number;
        grantedCritHits?: number;
        vipUntil?: string | null;
        droppedCard?: { isNew: boolean; card: CardDTO } | null;
      };
      user: UserProfile;
    }>('/api/shop/dev-confirm', {
      method: 'POST',
      body: JSON.stringify({ payload }),
    }),

  claimAdReward: () =>
    request<{
      rewardEnergy: number;
      adsWatchedToday: number;
      adsRemaining: number;
      user: UserProfile;
    }>('/api/ads/reward', { method: 'POST' }),

  uploadStory: (dataUrl: string) =>
    request<{ id: string; url: string }>('/api/stories', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),
};
