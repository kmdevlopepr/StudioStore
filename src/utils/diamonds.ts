import { DIAMONDS_PER_DOWNLOAD, type DiamondClaim } from '../types.ts';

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

const TIERS = [
  { name: 'Explorer', nameAr: 'مستكشف', min: 0 },
  { name: 'Collector', nameAr: 'جامع', min: 100 },
  { name: 'Curator', nameAr: 'منسّق', min: 250 },
  { name: 'Champion', nameAr: 'بطل', min: 500 },
  { name: 'Legend', nameAr: 'أسطورة', min: 1000 },
] as const;

export function buildDiamondClaimId(appId: string, version: string): string {
  const safeApp = appId.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 72) || 'app';
  const safeVer = version.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48) || 'v1';
  return `${safeApp}_${safeVer}`.slice(0, 128);
}

export function getDiamondTier(diamonds: number): DiamondTierInfo {
  let currentIdx = 0;
  for (let i = 0; i < TIERS.length; i++) {
    if (diamonds >= TIERS[i].min) currentIdx = i;
  }
  const current = TIERS[currentIdx];
  const next = TIERS[currentIdx + 1] || null;
  const progress = next
    ? Math.max(0, Math.min(100, Math.round(((diamonds - current.min) / (next.min - current.min)) * 100)))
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
    const claims = Array.isArray(parsed.claims) ? parsed.claims.slice(0, 60) : [];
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

export function awardGuestDiamonds(
  appId: string,
  appTitle: string,
  version: string
): { state: GuestDiamondState; awarded: boolean } {
  const current = loadGuestDiamonds();
  const claimId = buildDiamondClaimId(appId, version);
  if (current.claims.some((c) => c.id === claimId)) {
    return { state: current, awarded: false };
  }

  const newClaim: DiamondClaim = {
    id: claimId,
    userId: 'guest',
    appId: appId.slice(0, 80),
    appTitle: appTitle.slice(0, 80),
    version: version.slice(0, 32),
    amount: DIAMONDS_PER_DOWNLOAD,
    claimedAt: new Date().toISOString(),
  };

  const next: GuestDiamondState = {
    diamonds: current.diamonds + DIAMONDS_PER_DOWNLOAD,
    totalEarned: current.totalEarned + DIAMONDS_PER_DOWNLOAD,
    downloadsRewarded: current.downloadsRewarded + 1,
    claims: [newClaim, ...current.claims].slice(0, 60),
  };

  try {
    localStorage.setItem(GUEST_DIAMONDS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }

  return { state: next, awarded: true };
}
