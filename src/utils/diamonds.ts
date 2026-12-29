import { DIAMONDS_DAILY_BONUS, DIAMONDS_PER_DOWNLOAD, type DiamondClaim } from '../types.ts';

const GUEST_DIAMONDS_KEY = 'buildshelf-diamonds-guest-v1';

export interface GuestDiamondState {
  diamonds: number;
  totalEarned: number;
  downloadsRewarded: number;
  claims: DiamondClaim[];
}

export interface DiamondTierInfo {
  name: string;
  nameAr: string;
  min: number;
  nextMin: number | null;
  progress: number;
}

export const DIAMOND_TIERS = [
  { name: 'Explorer', nameAr: 'مستكشف', min: 0 },
  { name: 'Collector', nameAr: 'جامع', min: 100 },
  { name: 'Curator', nameAr: 'منسّق', min: 250 },
  { name: 'Champion', nameAr: 'بطل', min: 500 },
  { name: 'Legend', nameAr: 'أسطورة', min: 1000 },
] as const;

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildDailyClaimId(dateKey = getTodayDateKey()): string {
  return buildDiamondClaimId('daily-bonus', dateKey);
}

export function hasClaimedDailyToday(claims: DiamondClaim[]): boolean {
  const todayId = buildDailyClaimId();
  return claims.some((c) => c.id === todayId);
}

export function buildDiamondClaimId(appId: string, version: string): string {
  const safeApp = appId.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 72) || 'app';
  const safeVer = version.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48) || 'v1';
  return `${safeApp}_${safeVer}`.slice(0, 128);
}

export function getDiamondTier(totalEarned: number): DiamondTierInfo {
  const safePoints = Math.max(0, Math.floor(totalEarned || 0));
  let currentIdx = 0;
  for (let i = 0; i < DIAMOND_TIERS.length; i++) {
    if (safePoints >= DIAMOND_TIERS[i].min) currentIdx = i;
  }
  const current = DIAMOND_TIERS[currentIdx];
  const next = DIAMOND_TIERS[currentIdx + 1] || null;
  const progress = next
    ? Math.max(0, Math.min(100, Math.round(((safePoints - current.min) / (next.min - current.min)) * 100)))
    : 100;

  return {
    name: current.name,
    nameAr: current.nameAr,
    min: current.min,
    nextMin: next ? next.min : null,
    progress,
  };
}

export function loadGuestDiamonds(): GuestDiamondState {
  try {
    const raw = localStorage.getItem(GUEST_DIAMONDS_KEY);
    if (!raw) {
      return { diamonds: 0, totalEarned: 0, downloadsRewarded: 0, claims: [] };
    }
    const parsed = JSON.parse(raw) as Partial<GuestDiamondState>;
    const claims = Array.isArray(parsed.claims) ? parsed.claims.slice(0, 80) : [];
    const total = typeof parsed.totalEarned === 'number' && parsed.totalEarned >= 0 ? Math.floor(parsed.totalEarned) : 0;
    const balance = typeof parsed.diamonds === 'number' && parsed.diamonds >= 0 ? Math.floor(parsed.diamonds) : total;
    const count =
      typeof parsed.downloadsRewarded === 'number' && parsed.downloadsRewarded >= 0
        ? Math.floor(parsed.downloadsRewarded)
        : claims.length;
    return { diamonds: balance, totalEarned: total, downloadsRewarded: count, claims };
  } catch {
    return { diamonds: 0, totalEarned: 0, downloadsRewarded: 0, claims: [] };
  }
}

function saveGuestDiamonds(next: GuestDiamondState): void {
  try {
    localStorage.setItem(GUEST_DIAMONDS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
}

export function getAppDownloadReward(app?: { downloadRewardDiamonds?: number } | null): number {
  const custom = Math.floor(Number(app?.downloadRewardDiamonds || 0));
  if (custom > 0) return Math.min(50000, custom);
  return DIAMONDS_PER_DOWNLOAD;
}

export function awardGuestDiamonds(
  appId: string,
  appTitle: string,
  version: string,
  amount = DIAMONDS_PER_DOWNLOAD
): { state: GuestDiamondState; awarded: boolean } {
  const current = loadGuestDiamonds();
  const claimId = buildDiamondClaimId(appId, version);
  const reward = Math.max(1, Math.floor(amount));
  if (current.claims.some((c) => c.id === claimId)) {
    return { state: current, awarded: false };
  }

  const newClaim: DiamondClaim = {
    id: claimId,
    userId: 'guest',
    appId: appId.slice(0, 80),
    appTitle: appTitle.slice(0, 80),
    version: version.slice(0, 32),
    amount: reward,
    claimedAt: new Date().toISOString(),
  };

  const next: GuestDiamondState = {
    diamonds: current.diamonds + reward,
    totalEarned: current.totalEarned + reward,
    downloadsRewarded: current.downloadsRewarded + 1,
    claims: [newClaim, ...current.claims].slice(0, 80),
  };

  saveGuestDiamonds(next);
  return { state: next, awarded: true };
}

export function awardGuestDailyDiamonds(): { state: GuestDiamondState; awarded: boolean } {
  const dateKey = getTodayDateKey();
  return awardGuestDiamonds('daily-bonus', 'Daily Diamond Check-in', dateKey, DIAMONDS_DAILY_BONUS);
}

export function spendGuestDiamonds(
  appId: string,
  appTitle: string,
  cost: number
): { state: GuestDiamondState; spent: boolean } {
  const current = loadGuestDiamonds();
  const safeCost = Math.max(1, Math.floor(cost));
  if (current.diamonds < safeCost) {
    return { state: current, spent: false };
  }

  const spendClaim: DiamondClaim = {
    id: `unlock-${appId}-${Date.now()}`.slice(0, 128),
    userId: 'guest',
    appId: appId.slice(0, 80),
    appTitle: `Unlocked: ${appTitle}`.slice(0, 80),
    version: 'unlock',
    amount: -safeCost,
    claimedAt: new Date().toISOString(),
  };

  const next: GuestDiamondState = {
    diamonds: current.diamonds - safeCost,
    totalEarned: current.totalEarned,
    downloadsRewarded: current.downloadsRewarded,
    claims: [spendClaim, ...current.claims].slice(0, 80),
  };

  saveGuestDiamonds(next);
  return { state: next, spent: true };
}
