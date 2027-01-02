import {
  DIAMONDS_DAILY_BONUS,
  DIAMONDS_PER_DOWNLOAD,
  STUDIO_PASS_DAILY_BONUS,
  STUDIO_PASS_DIAMOND_PRICE,
  STUDIO_PASS_DOWNLOAD_MULTIPLIER,
  STUDIO_PASS_DURATION_DAYS,
  STUDIO_PASS_MONTHLY_GIFT,
  type DiamondClaim,
} from '../types.ts';

const GUEST_DIAMONDS_KEY = 'buildshelf-diamonds-guest-v1';
const GUEST_STUDIO_PASS_KEY = 'buildshelf-studio-pass-guest-v1';
const PASS_GOLD_BADGE_KEY = 'buildshelf-pass-gold-badge-v1';
const PASS_COMMENT_FRAME_KEY = 'buildshelf-pass-comment-frame-v1';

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
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateKey.trim())
    ? dateKey.trim()
    : getTodayDateKey();
  return `daily_${safeDate}`;
}

export function hasClaimedDailyToday(claims: DiamondClaim[]): boolean {
  const dateKey = getTodayDateKey();
  const todayId = buildDailyClaimId(dateKey);
  const legacyId = buildDiamondClaimId('daily-bonus', dateKey);
  return claims.some((c) => c.id === todayId || c.id === legacyId);
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function buildPassMonthlyGiftClaimId(monthKey = getCurrentMonthKey()): string {
  const safeMonth = /^\d{4}-\d{2}$/.test(monthKey.trim())
    ? monthKey.trim()
    : getCurrentMonthKey();
  return `pass_gift_${safeMonth}`;
}

export function hasClaimedPassGiftThisMonth(claims: DiamondClaim[]): boolean {
  const monthKey = getCurrentMonthKey();
  const giftId = buildPassMonthlyGiftClaimId(monthKey);
  const legacyId = buildDiamondClaimId('pass-monthly-gift', monthKey);
  return claims.some((c) => c.id === giftId || c.id === legacyId);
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

export function getAppDownloadReward(
  app?: { downloadRewardDiamonds?: number } | null,
  passActive = false
): number {
  const custom = Math.floor(Number(app?.downloadRewardDiamonds || 0));
  const base = custom > 0 ? Math.min(50000, custom) : DIAMONDS_PER_DOWNLOAD;
  if (!passActive) return base;
  return Math.min(50000, Math.round(base * STUDIO_PASS_DOWNLOAD_MULTIPLIER));
}

export function getEffectiveDailyBonus(passActive = false): number {
  return passActive ? STUDIO_PASS_DAILY_BONUS : DIAMONDS_DAILY_BONUS;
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

export function awardGuestDailyDiamonds(
  passActive = false
): { state: GuestDiamondState; awarded: boolean; amount: number } {
  const dateKey = getTodayDateKey();
  const amount = getEffectiveDailyBonus(passActive);
  const res = awardGuestDiamonds(
    'daily-bonus',
    passActive ? 'Pass 2× Daily Check-in' : 'Daily Diamond Check-in',
    dateKey,
    amount
  );
  return { ...res, amount };
}

export function awardGuestPassMonthlyGift(): {
  state: GuestDiamondState;
  awarded: boolean;
  amount: number;
} {
  const monthKey = getCurrentMonthKey();
  const res = awardGuestDiamonds(
    'pass-monthly-gift',
    'Studio Pass Monthly Gift',
    monthKey,
    STUDIO_PASS_MONTHLY_GIFT
  );
  return { ...res, amount: STUDIO_PASS_MONTHLY_GIFT };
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

export function isStudioPassActive(expiresAt: string | null | undefined): boolean {
  if (!expiresAt) return false;
  const ms = new Date(expiresAt).getTime();
  return Number.isFinite(ms) && ms > Date.now();
}

export function getStudioPassDaysRemaining(expiresAt: string | null | undefined): number {
  if (!expiresAt) return 0;
  const ms = new Date(expiresAt).getTime();
  if (!Number.isFinite(ms) || ms <= Date.now()) return 0;
  return Math.max(1, Math.ceil((ms - Date.now()) / 86_400_000));
}

export function computeExtendedPassExpiry(currentExpiresAt: string | null | undefined): string {
  const now = Date.now();
  const existingMs = currentExpiresAt ? new Date(currentExpiresAt).getTime() : 0;
  const baseMs = Number.isFinite(existingMs) && existingMs > now ? existingMs : now;
  const nextMs = baseMs + STUDIO_PASS_DURATION_DAYS * 86_400_000;
  return new Date(nextMs).toISOString();
}

export function loadGuestStudioPassExpiry(): string | null {
  try {
    const raw = localStorage.getItem(GUEST_STUDIO_PASS_KEY);
    if (!raw) return null;
    return isStudioPassActive(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function purchaseGuestStudioPass(): {
  state: GuestDiamondState;
  purchased: boolean;
  expiresAt: string | null;
} {
  const current = loadGuestDiamonds();
  if (current.diamonds < STUDIO_PASS_DIAMOND_PRICE) {
    return { state: current, purchased: false, expiresAt: loadGuestStudioPassExpiry() };
  }
  const expiresAt = computeExtendedPassExpiry(loadGuestStudioPassExpiry());
  const spendClaim: DiamondClaim = {
    id: `studio-pass-${Date.now()}`.slice(0, 128),
    userId: 'guest',
    appId: 'studio-store-pass',
    appTitle: 'Studio Store Pass (1 month)',
    version: 'pass',
    amount: -STUDIO_PASS_DIAMOND_PRICE,
    claimedAt: new Date().toISOString(),
  };
  const next: GuestDiamondState = {
    diamonds: current.diamonds - STUDIO_PASS_DIAMOND_PRICE,
    totalEarned: current.totalEarned,
    downloadsRewarded: current.downloadsRewarded,
    claims: [spendClaim, ...current.claims].slice(0, 80),
  };
  saveGuestDiamonds(next);
  try {
    localStorage.setItem(GUEST_STUDIO_PASS_KEY, expiresAt);
  } catch {
    // Ignore storage quota errors
  }
  return { state: next, purchased: true, expiresAt };
}

export function loadPassGoldBadgeEnabled(): boolean {
  try {
    const raw = localStorage.getItem(PASS_GOLD_BADGE_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function savePassGoldBadgeEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(PASS_GOLD_BADGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

export function loadPassCommentFrameEnabled(): boolean {
  try {
    const raw = localStorage.getItem(PASS_COMMENT_FRAME_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function savePassCommentFrameEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(PASS_COMMENT_FRAME_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}
