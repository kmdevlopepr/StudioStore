import type { SqlValue } from 'sql.js';
import {
  destroyAndRebuildSqliteDatabase,
  getSqliteDb,
  hashPassword,
  persistSqliteDb,
  queryOne,
  queryRows,
  readStoreConfigRow,
  safeJsonParse,
  syncOwnerSqliteRecords,
  verifyPassword,
  type DatabaseStats,
} from '../db/sqliteEngine.ts';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_STORE_CONFIG,
  isBootstrapOwnerEmail,
  isSupremeOwnerIdentity,
  DIAMONDS_DAILY_BONUS,
  DIAMONDS_PER_DOWNLOAD,
  STUDIO_PASS_DIAMOND_PRICE,
  STUDIO_PASS_MONTHLY_GIFT,
  FIELD_LIMITS,
  FIELD_PATTERNS,
  LISTING_CATEGORY_IDS,
  type AdminEmailRecord,
  type AdminRecord,
  type AppCategory,
  type AppDownloadStats,
  type AppFormInput,
  type AppReport,
  type AppReview,
  type AppStatus,
  type CountryRuleMode,
  type DailyStatPoint,
  type DeveloperProfile,
  type DeveloperStatus,
  type DiamondClaim,
  type DiamondRankEntry,
  type DiamondSummary,
  type DownloadStatisticsReport,
  type ListingCategoryId,
  type OfferBadgeKind,
  type OfferItemKind,
  type Platform,
  type PreRegistration,
  type RegisteredUserRecord,
  type Release,
  type ReleaseAvailability,
  type ReportReason,
  type ReportStatus,
  type StaffAccess,
  type StaffRole,
  type StoreApp,
  type StoreConfig,
  type StoreOfferItem,
  type StoreUser,
  type UserBookmark,
  type UserDownload,
  type UserOfferState,
  STUDIO_PASS_DURATION_DAYS,
} from '../types.ts';
import { DEFAULT_OFFER_BANNER } from '../data/showcaseOffers.ts';
import { compareVersions } from '../utils/deviceUpdates.ts';
import {
  buildDailyClaimId,
  buildDiamondClaimId,
  buildPassMonthlyGiftClaimId,
  computeExtendedPassExpiry,
  getAppDownloadReward,
  getCurrentMonthKey,
  getDiamondTier,
  getEffectiveDailyBonus,
  getTodayDateKey,
  isStudioPassActive,
} from '../utils/diamonds.ts';
import { isOfferExpired } from '../utils/offerCountdown.ts';
import { normalizePromoVideoUrl } from '../utils/youtube.ts';
import { normalizeCountriesList } from '../utils/countryAvailability.ts';
import { normalizeApkDownloadUrl } from '../utils/downloadManager.ts';
import {
  registerWithEmailPassword,
  signInWithEmailPassword,
  signInWithGoogle,
  signOutUser,
} from '../firebase.ts';
import {
  bootstrapOwnerCloudDatabase,
  commitCloudDiamondMutation,
  deleteCloudAdminEmail,
  deleteCloudAdminUid,
  deleteCloudApp,
  deleteCloudPreRegistration,
  deleteCloudReview,
  destroyAndRebuildCloudDatabase,
  fetchCloudAdminEmails,
  fetchCloudAdmins,
  fetchCloudAllDeveloperProfiles,
  fetchCloudBookmarks,
  fetchCloudDailyStats,
  fetchCloudDeveloperApps,
  fetchCloudDeveloperProfile,
  fetchCloudPreRegistrations,
  fetchCloudPublishedApps,
  fetchCloudRegisteredUsers,
  fetchCloudReleases,
  fetchCloudReports,
  fetchCloudReviews,
  fetchCloudStaffApps,
  fetchCloudStaffRole,
  fetchCloudStoreConfig,
  fetchCloudStudioPass,
  fetchCloudUnlockedApps,
  fetchCloudUserDiamonds,
  fetchCloudUserDownloads,
  fetchCloudUserOfferStates,
  getCloudAuthEmail,
  hasCloudAuthSession,
  incrementCloudDownloadCount,
  isOnlineWithDb,
  purgeNonOwnerAdminsInCloud,
  resolveCloudReport,
  reviewCloudDeveloperProfile,
  saveCloudStoreConfig,
  submitCloudReport,
  subscribeCloudPublishedApps,
  subscribeCloudStaffApps,
  subscribeCloudStoreConfig,
  syncCloudAdminUid,
  syncCloudBookmark,
  syncCloudDeveloperProfile,
  syncCloudPreRegistration,
  syncCloudStaffEmail,
  syncCloudUserDownload,
  syncCloudUserOfferState,
  syncCloudUserPrivateProfile,
  updateCloudAppFeatured,
  updateCloudAppStatus,
  updateCloudAppStudioPass,
  updateCloudReleaseAvailability,
  upsertCloudApp,
  upsertCloudRelease,
  upsertCloudReview,
} from './firestoreSync.ts';

export { getCloudAuthEmail, hasCloudAuthSession, isOnlineWithDb };

const SESSION_STORAGE_KEY = 'studiostore-session-v1';
const SESSION_PROVIDER_KEY = 'studiostore-session-provider-v1';
const PUBLIC_CATALOG_CACHE_KEY = 'studiostore-public-catalog-v1';
const STORE_CONFIG_CACHE_KEY = 'studiostore-store-config-v1';

export type SessionProvider = 'local' | 'google' | 'email';

function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function sanitizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of tags) {
    const t = raw.trim().toLowerCase().replace(/\s+/g, '-').slice(0, FIELD_LIMITS.tagMax);
    if (t && !seen.has(t)) {
      seen.add(t);
      clean.push(t);
    }
    if (clean.length >= FIELD_LIMITS.tagsCountMax) break;
  }
  return clean;
}

function isAllowedImageUrl(raw: string, allowEmpty: boolean): boolean {
  const s = raw.trim();
  if (!s) return allowEmpty;
  if (s.length <= FIELD_LIMITS.coverDataUrlMax && FIELD_PATTERNS.safeCoverDataUrl.test(s)) {
    return true;
  }
  if (s.length <= FIELD_LIMITS.urlMax && !s.includes('..') && FIELD_PATTERNS.httpOrEmpty.test(s)) {
    return true;
  }
  return false;
}

function sanitizeScreenshots(shots: string[]): string[] {
  const clean: string[] = [];
  for (const raw of shots) {
    const s = raw.trim();
    if (!s) continue;
    if (isAllowedImageUrl(s, false)) {
      clean.push(s);
    }
    if (clean.length >= FIELD_LIMITS.screenshotsCountMax) break;
  }
  return clean;
}

function sanitizeTrendingItems(raw: unknown): NonNullable<StoreConfig['trendingItems']> {
  if (!Array.isArray(raw)) return [];
  const out: NonNullable<StoreConfig['trendingItems']> = [];
  for (let i = 0; i < raw.length && out.length < FIELD_LIMITS.trendingItemsMax; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawId = typeof rec.id === 'string' ? rec.id.replace(/[^a-zA-Z0-9_-]/g, '') : '';
    const id = rawId.slice(0, 64) || `trend-${i + 1}`;
    const title = sanitizeString(String(rec.title ?? ''), FIELD_LIMITS.trendingTitleMax);
    if (!title) continue;
    const rawImg = typeof rec.imageUrl === 'string' ? rec.imageUrl.trim() : '';
    const isAllowedImg = isAllowedImageUrl(rawImg, true);
    out.push({
      id,
      eyebrow: sanitizeString(String(rec.eyebrow ?? ''), FIELD_LIMITS.trendingEyebrowMax),
      title,
      subtitle: sanitizeString(String(rec.subtitle ?? ''), FIELD_LIMITS.trendingSubtitleMax),
      imageUrl: isAllowedImg ? rawImg : '',
      appId: sanitizeString(String(rec.appId ?? ''), FIELD_LIMITS.appIdMax),
      ctaLabel: sanitizeString(String(rec.ctaLabel ?? ''), FIELD_LIMITS.trendingCtaMax),
      enabled: Boolean(rec.enabled),
    });
  }
  return out;
}

function sanitizeStoreOffers(raw: unknown): StoreOfferItem[] {
  if (!Array.isArray(raw)) return [];
  const out: StoreOfferItem[] = [];
  for (let i = 0; i < raw.length && out.length < FIELD_LIMITS.offersMax; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawId = typeof rec.id === 'string' ? rec.id.replace(/[^a-zA-Z0-9_-]/g, '') : '';
    const id = rawId.slice(0, 64) || `offer-${i + 1}`;
    const title = sanitizeString(String(rec.title ?? ''), FIELD_LIMITS.offerTitleMax);
    if (!title) continue;
    const kind: OfferItemKind = rec.kind === 'notification' ? 'notification' : 'offer';
    const rawBadge = String(rec.badgeKind ?? 'gift');
    const badgeKind: OfferBadgeKind =
      rawBadge === 'diamonds' || rawBadge === 'app' || rawBadge === 'store' || rawBadge === 'cleanup'
        ? rawBadge
        : 'gift';
    const rawBanner = typeof rec.bannerUrl === 'string' ? rec.bannerUrl.trim() : '';
    const bannerUrl = isAllowedImageUrl(rawBanner, true) ? rawBanner || DEFAULT_OFFER_BANNER : DEFAULT_OFFER_BANNER;
    const howToUse = Array.isArray(rec.howToUse)
      ? rec.howToUse.map((s) => sanitizeString(String(s ?? ''), 220)).filter(Boolean).slice(0, 6)
      : [];
    const eligibleAppIds = Array.isArray(rec.eligibleAppIds)
      ? rec.eligibleAppIds.map((s) => sanitizeString(String(s ?? ''), FIELD_LIMITS.appIdMax)).filter(Boolean).slice(0, 12)
      : [];
    const rawReward = Number(rec.rewardDiamonds ?? 0);
    const rewardDiamonds = Number.isFinite(rawReward)
      ? Math.max(0, Math.min(5000, Math.floor(rawReward)))
      : 0;
    const rawTarget = String(rec.targetSection ?? '');
    const targetSection =
      rawTarget === 'apps' || rawTarget === 'games' || rawTarget === 'tools' || rawTarget === 'updates' || rawTarget === 'downloads'
        ? rawTarget
        : undefined;

    out.push({
      id,
      kind,
      badgeKind,
      title,
      summary: sanitizeString(String(rec.summary ?? ''), FIELD_LIMITS.offerSummaryMax),
      description: sanitizeString(String(rec.description ?? ''), FIELD_LIMITS.offerDescMax),
      terms: sanitizeString(String(rec.terms ?? ''), FIELD_LIMITS.offerTermsMax),
      howToUse,
      endsAtLabel: sanitizeString(String(rec.endsAtLabel ?? ''), 60),
      endsAt: sanitizeString(String(rec.endsAt ?? ''), FIELD_LIMITS.isoTimestampMax),
      createdAt: sanitizeString(String(rec.createdAt ?? new Date().toISOString()), 48) || new Date().toISOString(),
      appId: sanitizeString(String(rec.appId ?? ''), FIELD_LIMITS.appIdMax),
      eligibleAppIds,
      rewardDiamonds,
      bannerUrl,
      targetSection,
      enabled: rec.enabled !== false,
    });
  }
  return out;
}

function rowToStoreApp(row: Record<string, SqlValue>): StoreApp {
  const category = (row.category === 'tools' || row.category === 'games' ? row.category : 'apps') as AppCategory;
  const listingRaw = String(row.listing_category || category);
  const listingCategory = (LISTING_CATEGORY_IDS as readonly string[]).includes(listingRaw)
    ? (listingRaw as ListingCategoryId)
    : category;
  const avail: ReleaseAvailability =
    row.release_availability === 'not_published'
      ? 'not_published'
      : row.release_availability === 'coming_soon'
      ? 'coming_soon'
      : 'available';
  const countryMode: CountryRuleMode =
    row.country_mode === 'allow' || row.country_mode === 'deny' ? row.country_mode : 'all';
  const statusRaw = String(row.status || 'published');
  const status: AppStatus =
    statusRaw === 'draft' || statusRaw === 'pending_review' || statusRaw === 'unpublished'
      ? statusRaw
      : 'published';

  return {
    id: String(row.id || ''),
    title: String(row.title || ''),
    tagline: String(row.tagline || ''),
    description: String(row.description || ''),
    category,
    listingCategory,
    releaseAvailability: avail,
    countryMode,
    countries: safeJsonParse<string[]>(row.countries_json, []),
    authorName: String(row.author_name || 'Studio Store'),
    ownerId: String(row.owner_id || 'studio-store-seed'),
    currentVersion: String(row.current_version || '1.0.0'),
    releaseDate: String(row.release_date || '2026-01-01'),
    fileName: String(row.file_name || 'app.apk'),
    fileSize: String(row.file_size || '0 MB'),
    fileSizeBytes: Number(row.file_size_bytes || 0),
    license: String(row.license || 'Free'),
    platforms: safeJsonParse<Platform[]>(row.platforms_json, ['Android']),
    downloadUrl: String(row.download_url || ''),
    githubRepoUrl: String(row.github_repo_url || ''),
    coverUrl: String(row.cover_url || ''),
    coverPreset: String(row.cover_preset || 'minimal-slate'),
    featuredBgUrl: String(row.featured_bg_url || ''),
    promoVideoUrl: String(row.promo_video_url || ''),
    featuredGradient: String(row.featured_gradient || ''),
    featuredOrder: Number(row.featured_order || 0),
    sha256: String(row.sha256 || ''),
    featured: Number(row.featured) === 1,
    status,
    downloadCount: Number(row.download_count || 0),
    changelog: String(row.changelog || ''),
    packageName: String(row.package_name || ''),
    minAndroid: String(row.min_android || 'Android 8.0+'),
    apkArch: String(row.apk_arch || 'universal'),
    ageRatingSystem: String(row.age_rating_system || 'PEGI'),
    ageRatingValue: String(row.age_rating_value || '3'),
    screenshots: safeJsonParse<string[]>(row.screenshots_json, []),
    tags: safeJsonParse<string[]>(row.tags_json, []),
    reviewNote: String(row.review_note || ''),
    diamondPrice: Math.max(0, Math.floor(Number(row.diamond_price || 0))),
    downloadRewardDiamonds: Math.max(0, Math.floor(Number(row.download_reward_diamonds || 0))),
    inStudioPass: Number(row.in_studio_pass || 0) === 1,
    passExclusive: Number(row.pass_exclusive || 0) === 1,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function rowToRelease(row: Record<string, SqlValue>): Release {
  return {
    id: String(row.id || ''),
    appId: String(row.app_id || ''),
    version: String(row.version || ''),
    releaseDate: String(row.release_date || ''),
    notes: String(row.notes || ''),
    fileName: String(row.file_name || ''),
    fileSize: String(row.file_size || ''),
    downloadUrl: String(row.download_url || ''),
    sha256: String(row.sha256 || ''),
    ownerId: String(row.owner_id || ''),
    createdAt: String(row.created_at || ''),
  };
}

function rowToReview(row: Record<string, SqlValue>): AppReview {
  return {
    id: String(row.id || ''),
    appId: String(row.app_id || ''),
    userId: String(row.user_id || ''),
    userName: String(row.user_name || 'Store Member'),
    userPhoto: String(row.user_photo || ''),
    rating: Number(row.rating || 5),
    comment: String(row.comment || ''),
    isPassSubscriber: Number(row.is_pass_subscriber || 0) === 1,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function rowToReport(row: Record<string, SqlValue>): AppReport {
  return {
    id: String(row.id || ''),
    appId: String(row.app_id || ''),
    appTitle: String(row.app_title || ''),
    appOwnerId: String(row.app_owner_id || ''),
    reporterId: String(row.reporter_id || ''),
    reporterEmail: String(row.reporter_email || ''),
    reason: (String(row.reason || 'other') as ReportReason),
    details: String(row.details || ''),
    status: (String(row.status || 'open') as ReportStatus),
    resolutionNote: String(row.resolution_note || ''),
    reviewedBy: String(row.reviewed_by || ''),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function rowToDevProfile(row: Record<string, SqlValue>): DeveloperProfile {
  return {
    uid: String(row.uid || ''),
    email: String(row.email || ''),
    displayName: String(row.display_name || ''),
    studioName: String(row.studio_name || ''),
    contactEmail: String(row.contact_email || ''),
    website: String(row.website || ''),
    bio: String(row.bio || ''),
    status: (String(row.status || 'pending') as DeveloperStatus),
    adminNote: String(row.admin_note || ''),
    reviewedBy: String(row.reviewed_by || ''),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function rowToStoreUser(row: Record<string, SqlValue>): StoreUser {
  const uid = String(row.uid || '');
  const email = String(row.email || '');
  return {
    uid,
    email,
    displayName: String(row.display_name || 'Store Member'),
    photoURL: String(row.photo_url || ''),
    emailVerified: true,
    isOwner: isSupremeOwnerIdentity(uid, email),
  };
}

// ---------------------------------------------------------
// SQLite & Google Authentication
// ---------------------------------------------------------
function readSessionUid(): string | null {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getSessionProvider(): SessionProvider | null {
  try {
    const val = localStorage.getItem(SESSION_PROVIDER_KEY);
    return val === 'google' || val === 'local' || val === 'email' ? val : null;
  } catch {
    return null;
  }
}

function writeSessionUid(uid: string | null, provider: SessionProvider = 'local'): void {
  try {
    if (uid) {
      localStorage.setItem(SESSION_STORAGE_KEY, uid);
      localStorage.setItem(SESSION_PROVIDER_KEY, provider);
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem(SESSION_PROVIDER_KEY);
    }
  } catch {
    // Ignore storage issues
  }
}

function generateUserId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function getHasOwnerAccount(): Promise<boolean> {
  const db = await getSqliteDb();
  const row = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT COUNT(*) as cnt FROM users WHERE is_owner = 1'
  );
  return Number(row?.cnt || 0) > 0;
}

export async function getCurrentSessionUser(): Promise<StoreUser | null> {
  const uid = readSessionUid();
  if (!uid) return null;
  try {
    const db = await getSqliteDb();
    const row = queryOne<Record<string, SqlValue>>(
      db,
      'SELECT uid, email, display_name, photo_url, is_owner FROM users WHERE uid = ?',
      [uid]
    );
    if (!row) {
      writeSessionUid(null);
      return null;
    }
    return rowToStoreUser(row);
  } catch {
    return null;
  }
}

function migrateSqliteUserUid(
  db: { run: (sql: string, params?: SqlValue[]) => void },
  oldUid: string,
  newUid: string
): void {
  if (!oldUid || !newUid || oldUid === newUid) return;
  try {
    db.run('UPDATE apps SET owner_id = ? WHERE owner_id = ?', [newUid, oldUid]);
    db.run('UPDATE releases SET owner_id = ? WHERE owner_id = ?', [newUid, oldUid]);
    db.run('UPDATE reviews SET user_id = ? WHERE user_id = ?', [newUid, oldUid]);
    db.run('UPDATE reports SET reporter_user_id = ? WHERE reporter_user_id = ?', [newUid, oldUid]);
    db.run('UPDATE reports SET app_owner_id = ? WHERE app_owner_id = ?', [newUid, oldUid]);
    db.run('UPDATE developer_profiles SET user_id = ? WHERE user_id = ?', [newUid, oldUid]);
    db.run('UPDATE staff_emails SET added_by = ? WHERE added_by = ?', [newUid, oldUid]);
    db.run('UPDATE admins SET uid = ? WHERE uid = ?', [newUid, oldUid]);
    db.run('UPDATE user_downloads SET user_id = ? WHERE user_id = ?', [newUid, oldUid]);
    db.run('UPDATE user_bookmarks SET user_id = ? WHERE user_id = ?', [newUid, oldUid]);
    db.run('UPDATE reward_summaries SET user_id = ? WHERE user_id = ?', [newUid, oldUid]);
    db.run('UPDATE diamond_claims SET user_id = ? WHERE user_id = ?', [newUid, oldUid]);
    db.run('UPDATE user_offer_states SET user_id = ? WHERE user_id = ?', [newUid, oldUid]);
    db.run('UPDATE user_unlocked_apps SET user_id = ? WHERE user_id = ?', [newUid, oldUid]);
    db.run('UPDATE users SET uid = ? WHERE uid = ?', [newUid, oldUid]);
  } catch (err) {
    console.warn('SQLite user UID migration non-fatal warning:', err);
  }
}

export async function registerLocalAccount(
  email: string,
  password: string,
  displayName: string
): Promise<StoreUser> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = sanitizeString(displayName, FIELD_LIMITS.displayNameMax) || cleanEmail.split('@')[0] || 'Member';
  if (!FIELD_PATTERNS.emailId.test(cleanEmail) || cleanEmail.length > FIELD_LIMITS.emailMax) {
    throw new Error('Please enter a valid email address.');
  }
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }

  const db = await getSqliteDb();
  const assignOwner = isBootstrapOwnerEmail(cleanEmail);
  const { saltHex, hashHex } = await hashPassword(password);
  const now = new Date().toISOString();

  // 1. Register with real Firebase Authentication so cloud publishing and security rules work
  let fbUser: { uid: string; email: string | null; displayName: string | null; photoURL: string | null; emailVerified?: boolean } | null = null;
  try {
    const created = await registerWithEmailPassword(cleanEmail, password, cleanName);
    fbUser = {
      uid: created.uid,
      email: created.email,
      displayName: created.displayName,
      photoURL: created.photoURL,
      emailVerified: created.emailVerified,
    };
  } catch (fbErr) {
    const code = (fbErr as { code?: string })?.code || '';
    const msg = fbErr instanceof Error ? fbErr.message : String(fbErr);
    const isOfflineErr =
      !navigator.onLine ||
      code === 'auth/network-request-failed' ||
      msg.includes('auth/network-request-failed') ||
      msg.includes('the client is offline');
    if (!isOfflineErr) {
      if (code === 'auth/email-already-in-use' || msg.includes('auth/email-already-in-use')) {
        throw new Error('An account with that email already exists. Switch to Sign in.');
      }
      if (code === 'auth/weak-password' || msg.includes('auth/weak-password')) {
        throw new Error('Password must be at least 6 characters long.');
      }
      if (code === 'auth/invalid-email' || msg.includes('auth/invalid-email')) {
        throw new Error('Please enter a valid email address.');
      }
      if (code === 'auth/too-many-requests' || msg.includes('auth/too-many-requests')) {
        throw new Error('Too many attempts. Please wait a minute and try again.');
      }
      if (code === 'auth/operation-not-allowed' || msg.includes('auth/operation-not-allowed')) {
        throw new Error('Email/password registration is currently disabled in Firebase Console.');
      }
      throw new Error(msg || 'Unable to create your account right now. Please try again.');
    }
    console.warn('Offline: Firebase registration deferred to local SQLite:', fbErr);
  }

  if (fbUser) {
    const existing = queryOne<Record<string, SqlValue>>(
      db,
      'SELECT uid FROM users WHERE email = ?',
      [cleanEmail]
    );
    if (existing && String(existing.uid) !== fbUser.uid) {
      migrateSqliteUserUid(db, String(existing.uid), fbUser.uid);
    }

    db.run(
      `INSERT OR REPLACE INTO users (
        uid, email, display_name, photo_url, password_salt, password_hash, is_owner, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?)`,
      [fbUser.uid, cleanEmail, cleanName, fbUser.photoURL || '', saltHex, hashHex, assignOwner ? 1 : 0, now, now]
    );
    await persistSqliteDb();
    writeSessionUid(fbUser.uid, 'email');
    return {
      uid: fbUser.uid,
      email: cleanEmail,
      displayName: cleanName,
      photoURL: fbUser.photoURL || '',
      emailVerified: fbUser.emailVerified ?? false,
      isOwner: assignOwner,
    };
  }

  // Fallback to local SQLite account only when offline
  const existing = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT uid FROM users WHERE email = ?',
    [cleanEmail]
  );
  if (existing) {
    throw new Error('An account with that email already exists. Switch to Sign in.');
  }

  const uid = generateUserId();
  db.run(
    `INSERT INTO users (
      uid, email, display_name, photo_url, password_salt, password_hash, is_owner, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?)`,
    [uid, cleanEmail, cleanName, '', saltHex, hashHex, assignOwner ? 1 : 0, now, now]
  );
  await persistSqliteDb();

  writeSessionUid(uid, 'local');
  return {
    uid,
    email: cleanEmail,
    displayName: cleanName,
    photoURL: '',
    emailVerified: false,
    isOwner: assignOwner,
  };
}

export async function signInLocalAccount(
  email: string,
  password: string
): Promise<StoreUser> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error('Enter both your email and password.');
  }

  // 1. Attempt Firebase Authentication first
  try {
    const user = await signInWithEmailPassword(cleanEmail, password);
    return await syncGoogleUserToSqlite(
      {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
        emailVerified: user.emailVerified,
      },
      'email'
    );
  } catch (fbErr) {
    const code = (fbErr as { code?: string })?.code || '';
    const msg = fbErr instanceof Error ? fbErr.message : String(fbErr);
    if (code === 'auth/user-disabled' || msg.includes('auth/user-disabled')) {
      throw new Error('This account has been disabled. Contact the store administrator.');
    }
    if (code === 'auth/too-many-requests' || msg.includes('auth/too-many-requests')) {
      throw new Error('Too many failed attempts. Please wait a minute and try again.');
    }
    if (code === 'auth/wrong-password' || msg.includes('auth/wrong-password')) {
      throw new Error('Incorrect password. Please try again.');
    }
    if (code === 'auth/invalid-email' || msg.includes('auth/invalid-email')) {
      throw new Error('Please enter a valid email address.');
    }
    // For auth/invalid-credential or auth/user-not-found, check if a legacy local-only SQLite account exists to migrate
    console.warn('Firebase Auth sign-in failed, checking local credentials:', msg);
    const db = await getSqliteDb();
    const row = queryOne<Record<string, SqlValue>>(
      db,
      'SELECT uid, email, display_name, photo_url, password_salt, password_hash, is_owner FROM users WHERE email = ?',
      [cleanEmail]
    );
    if (!row) {
      if (
        code === 'auth/invalid-credential' ||
        msg.includes('auth/invalid-credential')
      ) {
        throw new Error('Incorrect email or password. Please check your credentials and try again.');
      }
      if (code === 'auth/user-not-found' || msg.includes('auth/user-not-found')) {
        throw new Error('No account found for that email. Create an account first.');
      }
      if (code === 'auth/network-request-failed' || msg.includes('auth/network-request-failed') || !navigator.onLine) {
        throw new Error('You appear to be offline. Reconnect and try again.');
      }
      throw new Error(msg || 'No account found for that email. Create an account first.');
    }
    const salt = String(row.password_salt || '');
    const hash = String(row.password_hash || '');
    if (salt === 'google' && !hash) {
      if (code === 'auth/invalid-credential' || msg.includes('auth/invalid-credential')) {
        throw new Error('Incorrect password, or this account uses Google Sign-In above.');
      }
      throw new Error('This account uses Google Sign-In. Click "Continue with Google" above.');
    }
    if (hash) {
      const ok = await verifyPassword(password, salt, hash);
      if (!ok) {
        throw new Error('Incorrect password. Please try again.');
      }
    }

    // Legacy local password verified; migrate into Firebase Auth if not already registered
    try {
      const registered = await registerWithEmailPassword(
        cleanEmail,
        password,
        String(row.display_name || cleanEmail.split('@')[0])
      );
      return await syncGoogleUserToSqlite(
        {
          uid: registered.uid,
          email: registered.email,
          displayName: registered.displayName,
          photoURL: registered.photoURL,
          emailVerified: registered.emailVerified,
        },
        'email'
      );
    } catch {
      // If user is truly offline, allow local session; otherwise surface clear error
      if (navigator.onLine && (code === 'auth/invalid-credential' || msg.includes('auth/invalid-credential'))) {
        throw new Error('Incorrect password for your cloud account. Use Forgot password? to reset it.');
      }
    }

    const localUser = rowToStoreUser(row);
    writeSessionUid(localUser.uid, 'local');
    return localUser;
  }
}

export async function syncGoogleUserToSqlite(
  fbUser: {
    uid: string;
    email: string | null;
    displayName: string | null;
    photoURL: string | null;
    emailVerified?: boolean;
  },
  provider: 'google' | 'email' = 'google'
): Promise<StoreUser> {
  const db = await getSqliteDb();
  const cleanEmail = (fbUser.email || '').trim().toLowerCase().slice(0, FIELD_LIMITS.emailMax);
  const fallbackName = cleanEmail ? cleanEmail.split('@')[0] : 'Member';
  const cleanName =
    sanitizeString(fbUser.displayName || fallbackName, FIELD_LIMITS.displayNameMax) || 'Member';
  const cleanPhoto = sanitizeString(fbUser.photoURL || '', FIELD_LIMITS.urlMax);
  const isBootstrapOwner = isSupremeOwnerIdentity(fbUser.uid, cleanEmail);
  const now = new Date().toISOString();

  let existing = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT uid, email, display_name, photo_url, is_owner FROM users WHERE uid = ?',
    [fbUser.uid]
  );
  if (!existing && cleanEmail) {
    existing = queryOne<Record<string, SqlValue>>(
      db,
      'SELECT uid, email, display_name, photo_url, is_owner FROM users WHERE email = ?',
      [cleanEmail]
    );
  }

  if (existing) {
    const existingUid = String(existing.uid || fbUser.uid);
    if (existingUid !== fbUser.uid) {
      migrateSqliteUserUid(db, existingUid, fbUser.uid);
    }
    const nextOwner = isBootstrapOwner;
    const nextName = cleanName || String(existing.display_name || 'Member');
    const nextPhoto = cleanPhoto || String(existing.photo_url || '');

    db.run(
      'UPDATE users SET uid = ?, display_name = ?, photo_url = ?, is_owner = ?, updated_at = ? WHERE uid = ?',
      [fbUser.uid, nextName, nextPhoto, nextOwner ? 1 : 0, now, fbUser.uid]
    );
    await persistSqliteDb();

    writeSessionUid(fbUser.uid, provider);
    return {
      uid: fbUser.uid,
      email: String(existing.email || cleanEmail),
      displayName: nextName,
      photoURL: nextPhoto,
      emailVerified: fbUser.emailVerified !== false,
      isOwner: nextOwner,
    };
  }

  const assignOwner = isBootstrapOwner;

  db.run(
    `INSERT INTO users (
      uid, email, display_name, photo_url, password_salt, password_hash, is_owner, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?)`,
    [fbUser.uid, cleanEmail, cleanName, cleanPhoto, provider, '', assignOwner ? 1 : 0, now, now]
  );
  await persistSqliteDb();

  writeSessionUid(fbUser.uid, provider);
  return {
    uid: fbUser.uid,
    email: cleanEmail,
    displayName: cleanName,
    photoURL: cleanPhoto,
    emailVerified: fbUser.emailVerified !== false,
    isOwner: assignOwner,
  };
}

export async function signInWithGoogleAccount(): Promise<StoreUser> {
  const fbUser = await signInWithGoogle();
  return syncGoogleUserToSqlite(fbUser);
}

export async function signOutLocalAccount(): Promise<void> {
  writeSessionUid(null);
  await signOutUser().catch(() => {});
}

// ---------------------------------------------------------
// Form Validation
// ---------------------------------------------------------
export function validateAppForm(input: AppFormInput): string | null {
  const id = input.id.trim();
  if (!id || id.length > FIELD_LIMITS.appIdMax || !FIELD_PATTERNS.id.test(id)) {
    return 'App ID must use only letters, numbers, hyphens, or underscores (max 80 characters).';
  }
  if (!input.title.trim() || input.title.trim().length > FIELD_LIMITS.titleMax) {
    return 'Title is required (max 80 characters).';
  }
  if (!input.tagline.trim() || input.tagline.trim().length > FIELD_LIMITS.taglineMax) {
    return 'Tagline is required (max 140 characters).';
  }
  if (!input.description.trim() || input.description.trim().length > FIELD_LIMITS.descriptionMax) {
    return 'Description is required (max 4,000 characters).';
  }
  if (!input.authorName.trim() || input.authorName.trim().length > FIELD_LIMITS.authorNameMax) {
    return 'Developer/Publisher name is required (max 80 characters).';
  }
  if (
    !FIELD_PATTERNS.version.test(input.currentVersion.trim()) ||
    input.currentVersion.trim().length > FIELD_LIMITS.versionMax
  ) {
    return 'Version must look like 1.0.0 or 2.1.0-beta.';
  }
  if (!FIELD_PATTERNS.date.test(input.releaseDate.trim())) {
    return 'Release date must use YYYY-MM-DD format.';
  }
  if (!input.fileName.trim() || input.fileName.trim().length > FIELD_LIMITS.fileNameMax) {
    return 'Package file name is required.';
  }
  if (!input.fileSize.trim() || input.fileSize.trim().length > FIELD_LIMITS.fileSizeMax) {
    return 'File size label is required (e.g. 24.5 MB).';
  }
  if (!input.license.trim() || input.license.trim().length > FIELD_LIMITS.licenseMax) {
    return 'License is required (e.g. Free, MIT, Open Source).';
  }
  if (input.platforms.length < 1 || input.platforms.length > 6) {
    return 'Select at least one supported platform.';
  }
  const normalizedDownloadUrl = normalizeApkDownloadUrl(input.downloadUrl);
  if (!FIELD_PATTERNS.httpOrEmpty.test(normalizedDownloadUrl)) {
    return 'Download URL must start with https://, http://, or /api/drive/download/ (or stay empty for metadata-only draft).';
  }
  const normalizedGithubUrl = input.githubRepoUrl
    .trim()
    .replace(/^(?:https?:\/\/)?(github\.com\/[^\s]+)$/i, 'https://$1');
  if (!FIELD_PATTERNS.githubOrEmpty.test(normalizedGithubUrl)) {
    return 'GitHub Repo URL must start with https://github.com/ (or stay empty).';
  }
  const normalizedPromoUrl = normalizePromoVideoUrl(input.promoVideoUrl || '').trim();
  if (normalizedPromoUrl && !FIELD_PATTERNS.httpOrEmpty.test(normalizedPromoUrl)) {
    return 'YouTube promo video URL must be a valid https://youtube.com or https://youtu.be link.';
  }
  const coverTrimmed = input.coverUrl.trim();
  if (!isAllowedImageUrl(coverTrimmed, true)) {
    return 'App icon must be a valid https:// URL, built-in preset, or uploaded PNG/JPEG/WebP/GIF image (under 200 KB).';
  }
  const bgTrimmed = (input.featuredBgUrl || '').trim();
  if (!isAllowedImageUrl(bgTrimmed, true)) {
    return 'Featured background must be a valid https:// URL or uploaded PNG/JPEG/WebP/GIF image (under 200 KB).';
  }
  for (const shot of input.screenshots || []) {
    const cleanShot = String(shot || '').trim();
    if (cleanShot && !isAllowedImageUrl(cleanShot, false)) {
      return 'Each screenshot must be a valid https:// image URL or uploaded PNG/JPEG/WebP/GIF image (under 200 KB).';
    }
  }
  if (!FIELD_PATTERNS.sha256.test(input.sha256.trim())) {
    return 'SHA-256 checksum must be exactly 64 hex characters (or stay empty).';
  }
  if (!FIELD_PATTERNS.packageName.test(input.packageName.trim())) {
    return 'Android package name must look like com.example.app (or stay empty).';
  }
  if (input.changelog.length > FIELD_LIMITS.changelogMax) {
    return 'Release notes must be 2,000 characters or fewer.';
  }
  if (
    input.listingCategory &&
    !(LISTING_CATEGORY_IDS as readonly string[]).includes(input.listingCategory)
  ) {
    return 'Please choose a valid category listing.';
  }
  if (
    (input.countryMode === 'allow' || input.countryMode === 'deny') &&
    normalizeCountriesList(input.countries).length === 0
  ) {
    return input.countryMode === 'allow'
      ? 'Select at least one allowed country, or switch back to All countries.'
      : 'Select at least one excluded country, or switch back to All countries.';
  }
  return null;
}

// ---------------------------------------------------------
// Staff Roles & Profile Sync
// ---------------------------------------------------------
export async function checkStaffAccess(user: StoreUser | null): Promise<StaffAccess> {
  const none: StaffAccess = {
    isStaff: false,
    isFullAdmin: false,
    isOwner: false,
    isDeveloper: false,
    role: null,
  };
  if (!user) return none;

  const emailLower = (user.email || '').trim().toLowerCase();
  if (isSupremeOwnerIdentity(user.uid, emailLower)) {
    if (hasCloudAuthSession() && isOnlineWithDb()) {
      bootstrapOwnerCloudDatabase(user).catch(() => {});
    }
    return { isStaff: true, isFullAdmin: true, isOwner: true, isDeveloper: true, role: 'owner' };
  }

  const db = await getSqliteDb();
  let matchedRole: StaffRole | null = null;
  const usingCloudAuth = hasCloudAuthSession() && isOnlineWithDb();

  if (usingCloudAuth) {
    // Cloud Firestore is authoritative for staff roles so stale local SQLite entries
    // can never show admin controls to regular users or developers.
    matchedRole = await fetchCloudStaffRole(user.uid, emailLower);
  } else {
    if (emailLower) {
      const emailRow = queryOne<Record<string, SqlValue>>(
        db,
        'SELECT role FROM staff_emails WHERE email = ?',
        [emailLower]
      );
      if (emailRow) {
        const raw = String(emailRow.role || 'moderator');
        matchedRole = raw === 'admin' ? 'admin' : raw === 'developer' ? 'developer' : 'moderator';
      }
    }

    if (matchedRole !== 'admin') {
      const uidRow = queryOne<Record<string, SqlValue>>(
        db,
        'SELECT role FROM admins WHERE uid = ?',
        [user.uid]
      );
      if (uidRow) {
        const raw = String(uidRow.role || 'moderator');
        const uidRole: StaffRole = raw === 'admin' ? 'admin' : raw === 'developer' ? 'developer' : 'moderator';
        if (uidRole === 'admin' || !matchedRole) {
          matchedRole = uidRole;
        }
      }
    }
  }

  // Also check if user has an approved developer profile (cloud authoritative when online)
  let isApprovedDev = false;
  if (usingCloudAuth) {
    const cloudDev = await fetchCloudDeveloperProfile(user.uid);
    isApprovedDev = cloudDev?.status === 'approved';
  } else {
    const devRow = queryOne<Record<string, SqlValue>>(
      db,
      "SELECT status FROM developer_profiles WHERE uid = ? AND status = 'approved'",
      [user.uid]
    );
    isApprovedDev = Boolean(devRow);
  }

  if (!matchedRole && isApprovedDev) {
    matchedRole = 'developer';
  }

  if (!matchedRole) return none;
  return {
    isStaff: matchedRole === 'admin' || matchedRole === 'moderator',
    isFullAdmin: matchedRole === 'admin',
    isOwner: false,
    isDeveloper: matchedRole === 'developer' || isApprovedDev,
    role: matchedRole,
  };
}

export async function checkIsAdmin(user: StoreUser | null): Promise<boolean> {
  const access = await checkStaffAccess(user);
  return access.isStaff;
}

export async function syncUserProfile(user: StoreUser): Promise<void> {
  if (hasCloudAuthSession() && isOnlineWithDb()) {
    syncCloudUserPrivateProfile(user).catch(() => {});
  }
  const db = await getSqliteDb();
  const existing = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT display_name, photo_url FROM users WHERE uid = ?',
    [user.uid]
  );
  if (!existing) return;
  const cleanName = sanitizeString(user.displayName || 'Store Member', FIELD_LIMITS.displayNameMax);
  const cleanPhoto = sanitizeString(user.photoURL || '', FIELD_LIMITS.urlMax);
  if (String(existing.display_name || '') === cleanName && String(existing.photo_url || '') === cleanPhoto) {
    return;
  }
  db.run(
    'UPDATE users SET display_name = ?, photo_url = ?, updated_at = ? WHERE uid = ?',
    [cleanName, cleanPhoto, new Date().toISOString(), user.uid]
  );
  await persistSqliteDb();
}

export function clearStorefrontCache(): void {
  try {
    localStorage.removeItem(PUBLIC_CATALOG_CACHE_KEY);
    localStorage.removeItem(STORE_CONFIG_CACHE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function readCachedPublicApps(): StoreApp[] {
  try {
    const raw = localStorage.getItem(PUBLIC_CATALOG_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed as StoreApp[]).filter(
          (a) => a && a.ownerId !== 'studio-store-seed' && !a.isSamplePreview
        )
      : [];
  } catch {
    return [];
  }
}

function writeCachedPublicApps(apps: StoreApp[]): void {
  try {
    const published = apps.filter((a) => a.status === 'published' && !a.isSamplePreview).slice(0, 60);
    localStorage.setItem(PUBLIC_CATALOG_CACHE_KEY, JSON.stringify(published));
  } catch {
    // Retry without inline base64 data URLs if storage quota is tight
    try {
      const compact = apps
        .filter((a) => a.status === 'published' && !a.isSamplePreview)
        .slice(0, 60)
        .map((a) => ({
          ...a,
          coverUrl: a.coverUrl.startsWith('data:') ? '' : a.coverUrl,
          featuredBgUrl: (a.featuredBgUrl || '').startsWith('data:') ? '' : a.featuredBgUrl,
          screenshots: (a.screenshots || []).filter((s) => !s.startsWith('data:')),
        }));
      localStorage.setItem(PUBLIC_CATALOG_CACHE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore quota errors
    }
  }
}

export function readCachedStoreConfig(): StoreConfig | null {
  try {
    const raw = localStorage.getItem(STORE_CONFIG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoreConfig;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedStoreConfig(config: StoreConfig): void {
  try {
    localStorage.setItem(STORE_CONFIG_CACHE_KEY, JSON.stringify(config));
  } catch {
    // Ignore quota errors
  }
}

function sortAppsByRecency(apps: StoreApp[]): StoreApp[] {
  return [...apps].sort((a, b) =>
    String(b.updatedAt || b.releaseDate || '').localeCompare(
      String(a.updatedAt || a.releaseDate || '')
    )
  );
}

function mergeCloudAndBaseConfig(
  base: StoreConfig,
  cloudConfig: Partial<StoreConfig>
): StoreConfig {
  return {
    announcementEnabled:
      typeof cloudConfig.announcementEnabled === 'boolean'
        ? cloudConfig.announcementEnabled
        : base.announcementEnabled,
    announcementText:
      typeof cloudConfig.announcementText === 'string'
        ? cloudConfig.announcementText
        : base.announcementText,
    featuredIds: cloudConfig.featuredIds ?? base.featuredIds,
    sectionOrder:
      cloudConfig.sectionOrder && cloudConfig.sectionOrder.length > 0
        ? cloudConfig.sectionOrder
        : base.sectionOrder,
    categories:
      cloudConfig.categories && cloudConfig.categories.length > 0
        ? cloudConfig.categories
        : base.categories,
    defaultTags: cloudConfig.defaultTags ?? base.defaultTags,
    trendingItems: cloudConfig.trendingItems ?? base.trendingItems ?? [],
    offers: cloudConfig.offers ?? base.offers ?? [],
    hideDefaultCatalog:
      typeof cloudConfig.hideDefaultCatalog === 'boolean'
        ? cloudConfig.hideDefaultCatalog
        : base.hideDefaultCatalog ?? false,
    hiddenDefaultAppIds: cloudConfig.hiddenDefaultAppIds ?? base.hiddenDefaultAppIds ?? [],
    updatedAt: cloudConfig.updatedAt ?? base.updatedAt,
  };
}

async function writeStoreConfigToSqliteOnly(config: StoreConfig): Promise<void> {
  const db = await getSqliteDb();
  const now =
    typeof config.updatedAt === 'string' && config.updatedAt
      ? config.updatedAt
      : new Date().toISOString();
  db.run(
    `INSERT OR REPLACE INTO store_config (
      id, announcement_enabled, announcement_text, featured_ids_json,
      section_order_json, categories_json, default_tags_json,
      trending_items_json, offers_json, hide_default_catalog,
      hidden_default_app_ids_json, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      'main',
      config.announcementEnabled ? 1 : 0,
      sanitizeString(config.announcementText, FIELD_LIMITS.announcementMax),
      JSON.stringify((config.featuredIds || []).slice(0, FIELD_LIMITS.featuredIdsMax)),
      JSON.stringify((config.sectionOrder || DEFAULT_STORE_CONFIG.sectionOrder).slice(0, FIELD_LIMITS.sectionOrderMax)),
      JSON.stringify((config.categories || DEFAULT_STORE_CONFIG.categories).slice(0, FIELD_LIMITS.categoriesMax)),
      JSON.stringify(sanitizeTags(config.defaultTags || []).slice(0, FIELD_LIMITS.defaultTagsMax)),
      JSON.stringify(sanitizeTrendingItems(config.trendingItems)),
      JSON.stringify(sanitizeStoreOffers(config.offers)),
      config.hideDefaultCatalog ? 1 : 0,
      JSON.stringify(Array.isArray(config.hiddenDefaultAppIds) ? config.hiddenDefaultAppIds : []),
      now,
    ]
  );
  await persistSqliteDb();
  writeCachedStoreConfig(config);
}

async function mirrorCloudAppsToSqlite(
  cloudApps: StoreApp[],
  includeDrafts: boolean
): Promise<void> {
  const db = await getSqliteDb();
  const cloudIds = new Set(cloudApps.map((a) => a.id));

  db.run('BEGIN TRANSACTION');
  try {
    // Always clear static seed rows once live cloud responds
    db.run("DELETE FROM apps WHERE owner_id = 'studio-store-seed'");

    if (!includeDrafts) {
      const existingPub = queryRows<Record<string, SqlValue>>(
        db,
        "SELECT id FROM apps WHERE status = 'published'"
      );
      for (const row of existingPub) {
        const rowId = String(row.id || '');
        if (rowId && !cloudIds.has(rowId)) {
          db.run('DELETE FROM apps WHERE id = ?', [rowId]);
        }
      }
    } else if (!hasCloudAuthSession()) {
      const existingAll = queryRows<Record<string, SqlValue>>(db, 'SELECT id FROM apps');
      for (const row of existingAll) {
        const rowId = String(row.id || '');
        if (rowId && !cloudIds.has(rowId)) {
          db.run('DELETE FROM apps WHERE id = ?', [rowId]);
        }
      }
    }

    for (const app of cloudApps) {
      const now = new Date().toISOString();
      const createdAt =
        typeof app.createdAt === 'string' && app.createdAt ? app.createdAt : now;
      const updatedAt =
        typeof app.updatedAt === 'string' && app.updatedAt ? app.updatedAt : now;
      db.run(
        `INSERT INTO apps (
          id, title, tagline, description, category, listing_category,
          release_availability, country_mode, countries_json,
          author_name, owner_id, current_version, release_date,
          file_name, file_size, file_size_bytes, license, platforms_json,
          download_url, github_repo_url, cover_url, cover_preset,
          featured_bg_url, promo_video_url, featured_gradient, featured_order, sha256,
          featured, status, download_count, changelog, package_name,
          min_android, apk_arch, age_rating_system, age_rating_value,
          screenshots_json, tags_json, review_note, diamond_price, download_reward_diamonds, in_studio_pass, pass_exclusive, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          tagline = excluded.tagline,
          description = excluded.description,
          category = excluded.category,
          listing_category = excluded.listing_category,
          release_availability = excluded.release_availability,
          country_mode = excluded.country_mode,
          countries_json = excluded.countries_json,
          author_name = excluded.author_name,
          owner_id = excluded.owner_id,
          current_version = excluded.current_version,
          release_date = excluded.release_date,
          file_name = excluded.file_name,
          file_size = excluded.file_size,
          file_size_bytes = excluded.file_size_bytes,
          license = excluded.license,
          platforms_json = excluded.platforms_json,
          download_url = excluded.download_url,
          github_repo_url = excluded.github_repo_url,
          cover_url = excluded.cover_url,
          cover_preset = excluded.cover_preset,
          featured_bg_url = excluded.featured_bg_url,
          promo_video_url = excluded.promo_video_url,
          featured_gradient = excluded.featured_gradient,
          featured_order = excluded.featured_order,
          sha256 = excluded.sha256,
          featured = excluded.featured,
          status = excluded.status,
          download_count = excluded.download_count,
          changelog = excluded.changelog,
          package_name = excluded.package_name,
          min_android = excluded.min_android,
          apk_arch = excluded.apk_arch,
          age_rating_system = excluded.age_rating_system,
          age_rating_value = excluded.age_rating_value,
          screenshots_json = excluded.screenshots_json,
          tags_json = excluded.tags_json,
          review_note = excluded.review_note,
          diamond_price = excluded.diamond_price,
          download_reward_diamonds = excluded.download_reward_diamonds,
          in_studio_pass = excluded.in_studio_pass,
          pass_exclusive = excluded.pass_exclusive,
          updated_at = excluded.updated_at`,
        [
          app.id,
          app.title,
          app.tagline,
          app.description,
          app.category,
          app.listingCategory || app.category,
          app.releaseAvailability || 'available',
          app.countryMode || 'all',
          JSON.stringify(app.countries || []),
          app.authorName || 'Studio Store',
          app.ownerId || 'studio-store',
          app.currentVersion,
          app.releaseDate,
          app.fileName,
          app.fileSize,
          Math.max(0, Math.floor(app.fileSizeBytes || 0)),
          app.license || 'Free',
          JSON.stringify(app.platforms || ['Android']),
          app.downloadUrl || '',
          app.githubRepoUrl || '',
          app.coverUrl || '',
          app.coverPreset || 'minimal-slate',
          app.featuredBgUrl || '',
          app.promoVideoUrl || '',
          app.featuredGradient || '',
          Math.max(0, Math.floor(app.featuredOrder || 0)),
          app.sha256 || '',
          app.featured ? 1 : 0,
          app.status || 'published',
          Math.max(0, Math.floor(app.downloadCount || 0)),
          app.changelog || '',
          app.packageName || '',
          app.minAndroid || 'Android 8.0+',
          app.apkArch || 'universal',
          app.ageRatingSystem || 'PEGI',
          app.ageRatingValue || '3',
          JSON.stringify(app.screenshots || []),
          JSON.stringify(app.tags || []),
          app.reviewNote || '',
          Math.max(0, Math.floor(app.diamondPrice || 0)),
          Math.max(0, Math.min(50000, Math.floor(app.downloadRewardDiamonds || 0))),
          app.inStudioPass || app.passExclusive ? 1 : 0,
          app.passExclusive ? 1 : 0,
          createdAt,
          updatedAt,
        ]
      );
    }
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
  await persistSqliteDb();
}

// ---------------------------------------------------------
// Store Config
// ---------------------------------------------------------
export async function fetchStoreConfig(_forceRefresh = false): Promise<StoreConfig> {
  try {
    const db = await getSqliteDb();
    const localConfig = readStoreConfigRow(db);
    const cloudConfig = await fetchCloudStoreConfig();
    if (!cloudConfig) return localConfig;
    const merged = mergeCloudAndBaseConfig(DEFAULT_STORE_CONFIG, cloudConfig);
    writeStoreConfigToSqliteOnly(merged).catch(() => {});
    return merged;
  } catch (err) {
    console.warn('Could not read store config:', err);
    return readCachedStoreConfig() || { ...DEFAULT_STORE_CONFIG };
  }
}

export async function saveStoreConfig(config: StoreConfig): Promise<void> {
  await saveCloudStoreConfig(config);
  const savedConfig: StoreConfig = {
    ...config,
    updatedAt: new Date().toISOString(),
  };
  await writeStoreConfigToSqliteOnly(savedConfig);
}

// ---------------------------------------------------------
// Apps & Releases (Live Hosted Firestore + SQLite Offline Cache)
// ---------------------------------------------------------
export async function fetchStoreApps(
  includeDrafts: boolean,
  _forceRefresh = false
): Promise<StoreApp[]> {
  const cloudApps =
    includeDrafts && hasCloudAuthSession()
      ? (await fetchCloudStaffApps()) ?? (await fetchCloudPublishedApps())
      : await fetchCloudPublishedApps();

  if (cloudApps !== null) {
    const sorted = sortAppsByRecency(cloudApps);
    writeCachedPublicApps(sorted);
    mirrorCloudAppsToSqlite(sorted, includeDrafts).catch((err) => {
      console.warn('Could not mirror live catalog to offline SQLite cache:', err);
    });
    return sorted;
  }

  const db = await getSqliteDb();
  const rows = includeDrafts
    ? queryRows<Record<string, SqlValue>>(db, 'SELECT * FROM apps ORDER BY updated_at DESC')
    : queryRows<Record<string, SqlValue>>(
        db,
        "SELECT * FROM apps WHERE status = 'published' ORDER BY updated_at DESC"
      );
  return rows.map(rowToStoreApp);
}

export function subscribeToLiveCatalog(
  includeDrafts: boolean,
  onApps: (apps: StoreApp[]) => void,
  onError?: (err: Error) => void
): () => void {
  const handleSnapshot = (apps: StoreApp[]) => {
    const sorted = sortAppsByRecency(apps);
    writeCachedPublicApps(sorted);
    mirrorCloudAppsToSqlite(sorted, includeDrafts).catch(() => {});
    onApps(sorted);
  };

  if (includeDrafts && hasCloudAuthSession()) {
    return subscribeCloudStaffApps(handleSnapshot, onError);
  }
  return subscribeCloudPublishedApps(handleSnapshot, onError);
}

export function subscribeToLiveStoreConfig(
  onConfig: (config: StoreConfig) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeCloudStoreConfig((cloudConfig) => {
    if (!cloudConfig) return;
    const merged = mergeCloudAndBaseConfig(DEFAULT_STORE_CONFIG, cloudConfig);
    writeStoreConfigToSqliteOnly(merged).catch(() => {});
    onConfig(merged);
  }, onError);
}

export async function getUnsyncedLocalApps(cloudAppIds: string[]): Promise<StoreApp[]> {
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    "SELECT * FROM apps WHERE owner_id != 'studio-store-seed' ORDER BY updated_at DESC"
  );
  const cloudSet = new Set(cloudAppIds);
  return rows.map(rowToStoreApp).filter((app) => !cloudSet.has(app.id));
}

export async function syncLocalAppsToCloud(
  user: StoreUser,
  appIds?: string[]
): Promise<{ syncedApps: number; syncedConfig: boolean }> {
  let stage = 'sqlite-read';
  try {
    const db = await getSqliteDb();
    const rows = queryRows<Record<string, SqlValue>>(
      db,
      "SELECT * FROM apps WHERE owner_id != 'studio-store-seed' ORDER BY updated_at DESC"
    );
    const localApps = rows.map(rowToStoreApp);
    const filterSet = appIds && appIds.length > 0 ? new Set(appIds) : null;
    const targets = filterSet ? localApps.filter((a) => filterSet.has(a.id)) : localApps;

    stage = 'check-staff-access';
    const access = await checkStaffAccess(user);

    let syncedApps = 0;
    for (const app of targets) {
      stage = `upsert-app:${app.id}`;
      await upsertCloudApp({ ...app, ownerId: user.uid }, access.isStaff);
      const relRows = queryRows<Record<string, SqlValue>>(
        db,
        'SELECT * FROM releases WHERE app_id = ?',
        [app.id]
      );
      for (const relRow of relRows) {
        const rel = rowToRelease(relRow);
        stage = `upsert-release:${app.id}/${rel.id}`;
        await upsertCloudRelease({
          ...rel,
          ownerId:
            !rel.ownerId || rel.ownerId.startsWith('usr_') || rel.ownerId === 'studio-store-seed' || rel.ownerId === 'showcase'
              ? user.uid
              : rel.ownerId,
        });
      }
      syncedApps += 1;
    }

    let syncedConfig = false;
    if (access.isOwner || access.isFullAdmin) {
      stage = 'fetch-store-config';
      const cloudCfg = await fetchCloudStoreConfig();
      if (!cloudCfg) {
        stage = 'save-store-config';
        const localCfg = readStoreConfigRow(db);
        await saveCloudStoreConfig(localCfg);
        syncedConfig = true;
      }
    }

    return { syncedApps, syncedConfig };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.startsWith('Store denied write on') || msg.startsWith('Store rejected app fields')) {
      throw err;
    }
    throw new Error(`[stage=${stage}] ${msg}`);
  }
}

export async function discardLocalOnlyApps(appIds: string[]): Promise<void> {
  if (appIds.length === 0) return;
  const db = await getSqliteDb();
  db.run('BEGIN TRANSACTION');
  try {
    for (const id of appIds) {
      db.run('DELETE FROM releases WHERE app_id = ?', [id]);
      db.run('DELETE FROM reviews WHERE app_id = ?', [id]);
      db.run('DELETE FROM apps WHERE id = ?', [id]);
    }
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
  await persistSqliteDb();
}

export async function fetchDeveloperApps(uid: string): Promise<StoreApp[]> {
  const cloudApps = await fetchCloudDeveloperApps(uid);
  if (cloudApps !== null) {
    return sortAppsByRecency(cloudApps);
  }
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM apps WHERE owner_id = ? ORDER BY updated_at DESC',
    [uid]
  );
  return rows.map(rowToStoreApp);
}

export async function fetchAppReleases(appId: string): Promise<Release[]> {
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM releases WHERE app_id = ?',
    [appId]
  );
  const localReleases = rows.map(rowToRelease);
  const cloudReleases = await fetchCloudReleases(appId);
  const byId = new Map<string, Release>();
  for (const r of localReleases) byId.set(r.id, r);
  if (cloudReleases) {
    for (const r of cloudReleases) byId.set(r.id, r);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const dateCmp = b.releaseDate.localeCompare(a.releaseDate);
    if (dateCmp !== 0) return dateCmp;
    return compareVersions(b.version, a.version);
  });
}

export async function fetchRecentReleaseActivity(
  apps: StoreApp[]
): Promise<{ release: Release; appTitle: string; category: StoreApp['category'] }[]> {
  const db = await getSqliteDb();
  const appMap = new Map(apps.map((a) => [a.id, a]));
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM releases ORDER BY release_date DESC LIMIT 100'
  );
  const merged: { release: Release; appTitle: string; category: StoreApp['category'] }[] = [];
  for (const row of rows) {
    const release = rowToRelease(row);
    const app = appMap.get(release.appId);
    if (app) {
      merged.push({ release, appTitle: app.title, category: app.category });
    }
  }
  return merged;
}

export async function saveApp(
  input: AppFormInput,
  user: StoreUser,
  isEditing: boolean,
  options?: { isStaffWrite?: boolean }
): Promise<void> {
  const validationError = validateAppForm(input);
  if (validationError) throw new Error(validationError);

  const isStaffWrite = options?.isStaffWrite !== false;
  const id = input.id.trim();
  const now = new Date().toISOString();
  const safeStatus: AppStatus = ['published', 'draft', 'pending_review', 'unpublished'].includes(input.status)
    ? input.status
    : isStaffWrite
    ? 'published'
    : 'draft';
  const listingCategory = (LISTING_CATEGORY_IDS as readonly string[]).includes(input.listingCategory)
    ? input.listingCategory
    : input.category;
  const releaseAvailability: ReleaseAvailability =
    input.releaseAvailability === 'not_published'
      ? 'not_published'
      : input.releaseAvailability === 'coming_soon'
      ? 'coming_soon'
      : 'available';
  const countryMode: CountryRuleMode =
    input.countryMode === 'allow' || input.countryMode === 'deny' ? input.countryMode : 'all';
  const countries = countryMode === 'all' ? [] : normalizeCountriesList(input.countries);

  const db = await getSqliteDb();
  const existing = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT featured, featured_gradient, featured_order, owner_id, download_count, download_reward_diamonds, in_studio_pass, pass_exclusive, created_at FROM apps WHERE id = ?',
    [id]
  );

  if (!isEditing && existing) {
    throw new Error(
      `An app with Store ID "${id}" already exists. Choose a different Store ID or edit the existing app.`
    );
  }

  const safeOwnerId =
    existing && existing.owner_id && !String(existing.owner_id).startsWith('usr_')
      ? String(existing.owner_id)
      : user.uid;

  const safeDiamondPrice = isStaffWrite
    ? Math.max(0, Math.min(10000, Math.floor(Number(input.diamondPrice || 0))))
    : 0;
  const safeDownloadReward = isStaffWrite
    ? Math.max(0, Math.min(50000, Math.floor(Number(input.downloadRewardDiamonds || 0))))
    : existing
    ? Math.max(0, Math.min(50000, Math.floor(Number(existing.download_reward_diamonds || 0))))
    : 0;
  const safePassExclusive = isStaffWrite
    ? Boolean(input.passExclusive)
    : existing
    ? Number(existing.pass_exclusive || 0) === 1
    : false;
  const safeInStudioPass = isStaffWrite
    ? Boolean(input.inStudioPass || safePassExclusive)
    : existing
    ? Number(existing.in_studio_pass || 0) === 1 || safePassExclusive
    : false;
  const featured = isStaffWrite
    ? Boolean(input.featured)
    : existing
    ? Number(existing.featured || 0) === 1
    : false;
  const featuredGradient = isStaffWrite
    ? sanitizeString(input.featuredGradient || '', FIELD_LIMITS.featuredGradientMax)
    : existing
    ? String(existing.featured_gradient || '')
    : '';
  const featuredOrder = isStaffWrite
    ? Math.max(0, Math.min(999, Math.floor(input.featuredOrder || 0)))
    : existing
    ? Number(existing.featured_order || 0)
    : 0;

  const cleanTags = sanitizeTags(input.tags || []);
  const cleanShots = sanitizeScreenshots(input.screenshots || []);
  const cleanPlatforms = input.platforms.slice(0, 6);
  const releaseId = `v-${input.currentVersion.trim().replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 48) || 'initial'}`;

  const appToSave: StoreApp = {
    id,
    title: sanitizeString(input.title, FIELD_LIMITS.titleMax),
    tagline: sanitizeString(input.tagline, FIELD_LIMITS.taglineMax),
    description: sanitizeString(input.description, FIELD_LIMITS.descriptionMax),
    category: input.category,
    listingCategory,
    releaseAvailability,
    countryMode,
    countries,
    authorName: sanitizeString(input.authorName, FIELD_LIMITS.authorNameMax),
    ownerId: safeOwnerId,
    currentVersion: sanitizeString(input.currentVersion, FIELD_LIMITS.versionMax),
    releaseDate: input.releaseDate.trim(),
    fileName: sanitizeString(input.fileName, FIELD_LIMITS.fileNameMax),
    fileSize: sanitizeString(input.fileSize, FIELD_LIMITS.fileSizeMax),
    fileSizeBytes: Math.max(0, Math.floor(input.fileSizeBytes || 0)),
    license: sanitizeString(input.license, FIELD_LIMITS.licenseMax),
    platforms: cleanPlatforms,
    downloadUrl: sanitizeString(normalizeApkDownloadUrl(input.downloadUrl), FIELD_LIMITS.urlMax),
    githubRepoUrl: sanitizeString(
      input.githubRepoUrl.trim().replace(/^(?:https?:\/\/)?(github\.com\/[^\s]+)$/i, 'https://$1'),
      FIELD_LIMITS.urlMax
    ),
    coverUrl: sanitizeString(input.coverUrl, FIELD_LIMITS.coverDataUrlMax),
    coverPreset: sanitizeString(input.coverPreset || 'minimal-slate', 64),
    featuredBgUrl: sanitizeString(input.featuredBgUrl || '', FIELD_LIMITS.coverDataUrlMax),
    promoVideoUrl: sanitizeString(normalizePromoVideoUrl(input.promoVideoUrl || ''), FIELD_LIMITS.urlMax),
    featuredGradient,
    featuredOrder,
    sha256: sanitizeString(input.sha256, FIELD_LIMITS.sha256Max),
    featured,
    status: safeStatus,
    downloadCount: existing ? Math.max(0, Math.floor(Number(existing.download_count || 0))) : 0,
    changelog: sanitizeString(input.changelog, FIELD_LIMITS.changelogMax),
    packageName: sanitizeString(input.packageName, FIELD_LIMITS.packageNameMax),
    minAndroid: sanitizeString(input.minAndroid || 'Android 8.0+', FIELD_LIMITS.minAndroidMax),
    apkArch: sanitizeString(input.apkArch || 'universal', FIELD_LIMITS.apkArchMax),
    ageRatingSystem: sanitizeString(input.ageRatingSystem || 'PEGI', FIELD_LIMITS.ageRatingSystemMax),
    ageRatingValue: sanitizeString(input.ageRatingValue || '3', FIELD_LIMITS.ageRatingValueMax),
    screenshots: cleanShots,
    tags: cleanTags,
    reviewNote: '',
    diamondPrice: safeDiamondPrice,
    downloadRewardDiamonds: safeDownloadReward,
    inStudioPass: safeInStudioPass,
    passExclusive: safePassExclusive,
    createdAt: existing ? String(existing.created_at || now) : now,
    updatedAt: now,
  };

  // Publish to Cloud Firestore FIRST so failures surface immediately rather than silently saving locally
  await upsertCloudApp(appToSave, isStaffWrite, { preferCreate: !isEditing });
  let releaseSyncError: Error | null = null;
  if (!isEditing) {
    try {
      await upsertCloudRelease({
        id: releaseId,
        appId: id,
        version: appToSave.currentVersion,
        releaseDate: appToSave.releaseDate,
        notes: appToSave.changelog || 'Initial release.',
        fileName: appToSave.fileName,
        fileSize: appToSave.fileSize,
        downloadUrl: appToSave.downloadUrl,
        sha256: appToSave.sha256,
        ownerId: user.uid,
        createdAt: now,
      });
    } catch (relErr) {
      releaseSyncError = relErr instanceof Error ? relErr : new Error(String(relErr));
    }
  }

  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      `INSERT INTO apps (
        id, title, tagline, description, category, listing_category,
        release_availability, country_mode, countries_json,
        author_name, owner_id, current_version, release_date,
        file_name, file_size, file_size_bytes, license, platforms_json,
        download_url, github_repo_url, cover_url, cover_preset,
        featured_bg_url, promo_video_url, featured_gradient, featured_order, sha256,
        featured, status, download_count, changelog, package_name,
        min_android, apk_arch, age_rating_system, age_rating_value,
        screenshots_json, tags_json, review_note, diamond_price, download_reward_diamonds, in_studio_pass, pass_exclusive, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        tagline = excluded.tagline,
        description = excluded.description,
        category = excluded.category,
        listing_category = excluded.listing_category,
        release_availability = excluded.release_availability,
        country_mode = excluded.country_mode,
        countries_json = excluded.countries_json,
        author_name = excluded.author_name,
        current_version = excluded.current_version,
        release_date = excluded.release_date,
        file_name = excluded.file_name,
        file_size = excluded.file_size,
        file_size_bytes = excluded.file_size_bytes,
        license = excluded.license,
        platforms_json = excluded.platforms_json,
        download_url = excluded.download_url,
        github_repo_url = excluded.github_repo_url,
        cover_url = excluded.cover_url,
        cover_preset = excluded.cover_preset,
        featured_bg_url = excluded.featured_bg_url,
        promo_video_url = excluded.promo_video_url,
        featured_gradient = excluded.featured_gradient,
        featured_order = excluded.featured_order,
        sha256 = excluded.sha256,
        featured = excluded.featured,
        status = excluded.status,
        changelog = excluded.changelog,
        package_name = excluded.package_name,
        min_android = excluded.min_android,
        apk_arch = excluded.apk_arch,
        age_rating_system = excluded.age_rating_system,
        age_rating_value = excluded.age_rating_value,
        screenshots_json = excluded.screenshots_json,
        tags_json = excluded.tags_json,
        diamond_price = excluded.diamond_price,
        download_reward_diamonds = excluded.download_reward_diamonds,
        in_studio_pass = excluded.in_studio_pass,
        pass_exclusive = excluded.pass_exclusive,
        updated_at = excluded.updated_at`,
      [
        appToSave.id,
        appToSave.title,
        appToSave.tagline,
        appToSave.description,
        appToSave.category,
        listingCategory,
        appToSave.releaseAvailability || 'available',
        appToSave.countryMode || 'all',
        JSON.stringify(countries),
        appToSave.authorName,
        appToSave.ownerId,
        appToSave.currentVersion,
        appToSave.releaseDate,
        appToSave.fileName,
        appToSave.fileSize,
        appToSave.fileSizeBytes,
        appToSave.license,
        JSON.stringify(cleanPlatforms),
        appToSave.downloadUrl,
        appToSave.githubRepoUrl,
        appToSave.coverUrl,
        appToSave.coverPreset,
        appToSave.featuredBgUrl || '',
        appToSave.promoVideoUrl || '',
        featuredGradient,
        featuredOrder,
        appToSave.sha256,
        featured ? 1 : 0,
        safeStatus,
        appToSave.downloadCount,
        appToSave.changelog,
        appToSave.packageName || '',
        appToSave.minAndroid || 'Android 8.0+',
        appToSave.apkArch || 'universal',
        appToSave.ageRatingSystem || 'PEGI',
        appToSave.ageRatingValue || '3',
        JSON.stringify(cleanShots),
        JSON.stringify(cleanTags),
        '',
        safeDiamondPrice,
        safeDownloadReward,
        safeInStudioPass ? 1 : 0,
        safePassExclusive ? 1 : 0,
        String(appToSave.createdAt || now),
        now,
      ]
    );
    if (!isEditing && !releaseSyncError) {
      db.run(
        `INSERT OR REPLACE INTO releases (
          id, app_id, version, release_date, notes, file_name,
          file_size, download_url, sha256, owner_id, created_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [
          releaseId,
          id,
          appToSave.currentVersion,
          appToSave.releaseDate,
          appToSave.changelog || 'Initial release.',
          appToSave.fileName,
          appToSave.fileSize,
          appToSave.downloadUrl,
          appToSave.sha256,
          user.uid,
          now,
        ]
      );
    }
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
  await persistSqliteDb();
  if (releaseSyncError) {
    throw releaseSyncError;
  }
}

export async function publishNewRelease(
  app: StoreApp,
  release: {
    version: string;
    releaseDate: string;
    notes: string;
    fileName: string;
    fileSize: string;
    fileSizeBytes: number;
    downloadUrl: string;
    sha256: string;
  },
  user: StoreUser,
  options?: { isStaffWrite?: boolean }
): Promise<void> {
  if (!FIELD_PATTERNS.version.test(release.version.trim())) {
    throw new Error('Version must look like 1.2.0 or 2.0.0-rc1.');
  }
  if (!FIELD_PATTERNS.date.test(release.releaseDate.trim())) {
    throw new Error('Date must use YYYY-MM-DD format.');
  }
  if (!FIELD_PATTERNS.httpOrEmpty.test(normalizeApkDownloadUrl(release.downloadUrl))) {
    throw new Error('Download URL must start with https://, http://, or /api/drive/download/ (or stay empty).');
  }
  if (!FIELD_PATTERNS.sha256.test(release.sha256.trim())) {
    throw new Error('SHA-256 must be 64 hex characters (or stay empty).');
  }

  const isStaffWrite = options?.isStaffWrite !== false;
  const releaseId = `v-${release.version.trim().replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 48)}`;
  const now = new Date().toISOString();
  const db = await getSqliteDb();
  const existingRel = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT id FROM releases WHERE app_id = ? AND id = ?',
    [app.id, releaseId]
  );
  if (existingRel) {
    throw new Error(
      `Version v${release.version.trim()} already exists for ${app.title}. Enter a newer version number.`
    );
  }

  const releasePayload: Release = {
    id: releaseId,
    appId: app.id,
    version: sanitizeString(release.version, FIELD_LIMITS.versionMax),
    releaseDate: release.releaseDate.trim(),
    notes: sanitizeString(release.notes, FIELD_LIMITS.changelogMax),
    fileName: sanitizeString(release.fileName, FIELD_LIMITS.fileNameMax),
    fileSize: sanitizeString(release.fileSize, FIELD_LIMITS.fileSizeMax),
    downloadUrl: sanitizeString(normalizeApkDownloadUrl(release.downloadUrl), FIELD_LIMITS.urlMax),
    sha256: sanitizeString(release.sha256, FIELD_LIMITS.sha256Max),
    ownerId: user.uid,
    createdAt: now,
  };

  const nextApp: StoreApp = {
    ...app,
    currentVersion: releasePayload.version,
    releaseDate: releasePayload.releaseDate,
    fileName: releasePayload.fileName,
    fileSize: releasePayload.fileSize,
    fileSizeBytes: Math.max(0, Math.floor(release.fileSizeBytes || 0)),
    downloadUrl: releasePayload.downloadUrl,
    sha256: releasePayload.sha256,
    changelog: releasePayload.notes,
    updatedAt: now,
  };

  await upsertCloudApp(nextApp, isStaffWrite);
  await upsertCloudRelease(releasePayload);

  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      `INSERT OR REPLACE INTO releases (
        id, app_id, version, release_date, notes, file_name,
        file_size, download_url, sha256, owner_id, created_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [
        releasePayload.id,
        releasePayload.appId,
        releasePayload.version,
        releasePayload.releaseDate,
        releasePayload.notes,
        releasePayload.fileName,
        releasePayload.fileSize,
        releasePayload.downloadUrl,
        releasePayload.sha256,
        user.uid,
        now,
      ]
    );
    db.run(
      `UPDATE apps SET
        current_version = ?, release_date = ?, file_name = ?, file_size = ?,
        file_size_bytes = ?, download_url = ?, sha256 = ?, changelog = ?, updated_at = ?
      WHERE id = ?`,
      [
        releasePayload.version,
        releasePayload.releaseDate,
        releasePayload.fileName,
        releasePayload.fileSize,
        nextApp.fileSizeBytes,
        releasePayload.downloadUrl,
        releasePayload.sha256,
        releasePayload.notes,
        now,
        app.id,
      ]
    );
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
  await persistSqliteDb();
}

export async function setAppStatus(
  appId: string,
  status: AppStatus,
  reviewNote?: string
): Promise<void> {
  await updateCloudAppStatus(appId, status, reviewNote);
  const db = await getSqliteDb();
  const now = new Date().toISOString();
  if (typeof reviewNote === 'string') {
    db.run(
      'UPDATE apps SET status = ?, review_note = ?, updated_at = ? WHERE id = ?',
      [status, sanitizeString(reviewNote, FIELD_LIMITS.noteMax), now, appId]
    );
  } else {
    db.run('UPDATE apps SET status = ?, updated_at = ? WHERE id = ?', [status, now, appId]);
  }
  await persistSqliteDb();
}

export async function toggleAppStatus(app: StoreApp): Promise<void> {
  await setAppStatus(app.id, app.status === 'published' ? 'unpublished' : 'published');
}

export async function setAppReleaseAvailability(
  appId: string,
  releaseAvailability: ReleaseAvailability
): Promise<void> {
  await updateCloudReleaseAvailability(appId, releaseAvailability);
  const db = await getSqliteDb();
  const now = new Date().toISOString();
  db.run('UPDATE apps SET release_availability = ?, updated_at = ? WHERE id = ?', [
    releaseAvailability,
    now,
    appId,
  ]);
  await persistSqliteDb();
}

export async function updateAppFeatured(
  appId: string,
  featured: boolean,
  featuredOrder: number,
  featuredGradient?: string
): Promise<void> {
  const orderVal = Math.max(0, Math.min(999, Math.floor(featuredOrder)));
  await updateCloudAppFeatured(appId, featured, orderVal, featuredGradient);
  const db = await getSqliteDb();
  const now = new Date().toISOString();
  if (typeof featuredGradient === 'string') {
    db.run(
      'UPDATE apps SET featured = ?, featured_order = ?, featured_gradient = ?, updated_at = ? WHERE id = ?',
      [
        featured ? 1 : 0,
        orderVal,
        sanitizeString(featuredGradient, FIELD_LIMITS.featuredGradientMax),
        now,
        appId,
      ]
    );
  } else {
    db.run(
      'UPDATE apps SET featured = ?, featured_order = ?, updated_at = ? WHERE id = ?',
      [featured ? 1 : 0, orderVal, now, appId]
    );
  }
  await persistSqliteDb();
}

export async function toggleAppStudioPass(
  appId: string,
  inStudioPass: boolean,
  passExclusive?: boolean
): Promise<void> {
  const nextExclusive =
    typeof passExclusive === 'boolean' ? passExclusive : inStudioPass ? undefined : false;
  const nextInPass = Boolean(inStudioPass || nextExclusive);
  await updateCloudAppStudioPass(appId, nextInPass, nextExclusive);
  const db = await getSqliteDb();
  const now = new Date().toISOString();
  if (typeof nextExclusive === 'boolean') {
    db.run(
      'UPDATE apps SET in_studio_pass = ?, pass_exclusive = ?, updated_at = ? WHERE id = ?',
      [nextInPass ? 1 : 0, nextExclusive ? 1 : 0, now, appId]
    );
  } else {
    db.run('UPDATE apps SET in_studio_pass = ?, updated_at = ? WHERE id = ?', [
      nextInPass ? 1 : 0,
      now,
      appId,
    ]);
  }
  await persistSqliteDb();
}

export async function fetchUserStudioPassExpiry(uid: string | null): Promise<string | null> {
  if (!uid) {
    return null;
  }
  const db = await getSqliteDb();
  db.run(`
    CREATE TABLE IF NOT EXISTS studio_pass_subscriptions (
      user_id    TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
  const localRow = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT expires_at FROM studio_pass_subscriptions WHERE user_id = ?',
    [uid]
  );
  const localExpiry = localRow ? String(localRow.expires_at || '') : '';
  const cloudExpiry = await fetchCloudStudioPass(uid);

  let best: string | null = null;
  if (localExpiry && isStudioPassActive(localExpiry)) best = localExpiry;
  if (cloudExpiry && isStudioPassActive(cloudExpiry)) {
    if (!best || new Date(cloudExpiry).getTime() > new Date(best).getTime()) {
      best = cloudExpiry;
    }
    if (cloudExpiry !== localExpiry) {
      db.run(
        `INSERT INTO studio_pass_subscriptions (user_id, expires_at, updated_at)
         VALUES (?,?,?)
         ON CONFLICT(user_id) DO UPDATE SET expires_at = excluded.expires_at, updated_at = excluded.updated_at`,
        [uid, cloudExpiry, new Date().toISOString()]
      );
      await persistSqliteDb();
    }
  }
  return best;
}

export async function purchaseStudioStorePass(
  user: StoreUser | null
): Promise<{
  purchased: boolean;
  diamonds: number;
  expiresAt: string | null;
  reason?: 'insufficient' | 'auth_required';
}> {
  if (!user) {
    return {
      purchased: false,
      diamonds: 0,
      expiresAt: null,
      reason: 'auth_required',
    };
  }

  const db = await getSqliteDb();
  db.run(`
    CREATE TABLE IF NOT EXISTS studio_pass_subscriptions (
      user_id    TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
  // Hydrate cloud balance first in case this device just reinstalled the APK
  await fetchUserDiamonds(user.uid);
  const sumRow = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT diamonds, total_earned, downloads_rewarded FROM reward_summaries WHERE user_id = ?',
    [user.uid]
  );
  const currentBalance = Number(sumRow?.diamonds || 0);
  const currentExpiry = await fetchUserStudioPassExpiry(user.uid);
  if (currentBalance < STUDIO_PASS_DIAMOND_PRICE) {
    return {
      purchased: false,
      diamonds: currentBalance,
      expiresAt: currentExpiry,
      reason: 'insufficient',
    };
  }

  const claimId = `pass_buy_${Date.now()}`;
  const cloudRes = await commitCloudDiamondMutation({
    uid: user.uid,
    claimId,
    appId: 'studio_pass_purchase',
    appTitle: 'Studio Store Pass (1 month)',
    version: 'pass',
    amount: -STUDIO_PASS_DIAMOND_PRICE,
    extendPassDays: STUDIO_PASS_DURATION_DAYS,
  });

  if (cloudRes.insufficient) {
    return {
      purchased: false,
      diamonds: cloudRes.diamonds ?? currentBalance,
      expiresAt: currentExpiry,
      reason: 'insufficient',
    };
  }

  const nextBalance =
    cloudRes.synced && typeof cloudRes.diamonds === 'number'
      ? cloudRes.diamonds
      : Math.max(0, currentBalance - STUDIO_PASS_DIAMOND_PRICE);
  const nextExpiry = cloudRes.expiresAt || computeExtendedPassExpiry(currentExpiry);
  const now = new Date().toISOString();

  db.run('BEGIN TRANSACTION');
  try {
    if (sumRow) {
      db.run(
        `UPDATE reward_summaries SET
          diamonds = ?,
          last_claim_id = ?,
          updated_at = ?
         WHERE user_id = ?`,
        [nextBalance, claimId, now, user.uid]
      );
    } else {
      db.run(
        `INSERT INTO reward_summaries (
          user_id, diamonds, total_earned, downloads_rewarded, last_claim_id, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?)`,
        [user.uid, nextBalance, cloudRes.totalEarned ?? nextBalance, 0, claimId, now, now]
      );
    }
    db.run(
      `INSERT OR REPLACE INTO diamond_claims (id, user_id, app_id, app_title, version, amount, claimed_at)
       VALUES (?,?,?,?,?,?,?)`,
      [
        claimId,
        user.uid,
        'studio_pass_purchase',
        'Studio Store Pass (1 month)',
        'pass',
        -STUDIO_PASS_DIAMOND_PRICE,
        now,
      ]
    );
    db.run(
      `INSERT INTO studio_pass_subscriptions (user_id, expires_at, updated_at)
       VALUES (?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET expires_at = excluded.expires_at, updated_at = excluded.updated_at`,
      [user.uid, nextExpiry, now]
    );
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    console.warn('Studio Store Pass purchase failed:', err);
    return {
      purchased: false,
      diamonds: currentBalance,
      expiresAt: currentExpiry,
      reason: 'insufficient',
    };
  }
  await persistSqliteDb();
  return {
    purchased: true,
    diamonds: nextBalance,
    expiresAt: nextExpiry,
  };
}

export interface TopStoreComment {
  review: AppReview;
  app: StoreApp;
}

export async function fetchTopStoreComments(
  apps: StoreApp[],
  maxComments = 12
): Promise<TopStoreComment[]> {
  const realPublished = apps.filter((a) => !a.isSamplePreview && a.status === 'published');
  if (realPublished.length === 0) return [];

  const appById = new Map(realPublished.map((a) => [a.id, a]));
  const reviewMap = new Map<string, TopStoreComment>();

  // Pull local SQLite written reviews first
  try {
    const db = await getSqliteDb();
    const rows = queryRows<Record<string, SqlValue>>(
      db,
      `SELECT * FROM reviews
       WHERE TRIM(comment) != ''
       ORDER BY is_pass_subscriber DESC, rating DESC, LENGTH(comment) DESC, updated_at DESC
       LIMIT 40`
    );
    for (const row of rows) {
      const appId = String(row.app_id || '');
      const app = appById.get(appId);
      if (!app) continue;
      const revId = `${appId}:${String(row.id || '')}`;
      reviewMap.set(revId, {
        app,
        review: {
          id: String(row.id || ''),
          appId,
          userId: String(row.user_id || ''),
          userName: String(row.user_name || 'User'),
          userPhoto: String(row.user_photo || ''),
          rating: Math.max(1, Math.min(5, Math.round(Number(row.rating || 5)))),
          comment: String(row.comment || '').trim(),
          isPassSubscriber: Number(row.is_pass_subscriber || 0) === 1,
          createdAt: String(row.created_at || ''),
          updatedAt: String(row.updated_at || ''),
        },
      });
    }
  } catch {
    // Non-blocking fallback
  }

  // Merge cloud reviews from top apps (bounded to 10 apps to stay quota-friendly)
  if (isOnlineWithDb()) {
    const topApps = [...realPublished]
      .sort((a, b) => (b.downloadCount || 0) - (a.downloadCount || 0))
      .slice(0, 10);
    const results = await Promise.allSettled(
      topApps.map(async (app) => ({ app, reviews: await fetchCloudReviews(app.id) }))
    );
    for (const r of results) {
      if (r.status !== 'fulfilled' || !r.value.reviews) continue;
      const { app, reviews } = r.value;
      for (const rev of reviews) {
        const text = (rev.comment || '').trim();
        if (!text) continue;
        const revId = `${app.id}:${rev.id}`;
        const existing = reviewMap.get(revId);
        reviewMap.set(revId, {
          app,
          review: {
            ...rev,
            comment: text,
            isPassSubscriber: Boolean(rev.isPassSubscriber || existing?.review.isPassSubscriber),
          },
        });
      }
    }
  }

  return Array.from(reviewMap.values())
    .sort((a, b) => {
      const aPass = a.review.isPassSubscriber ? 1 : 0;
      const bPass = b.review.isPassSubscriber ? 1 : 0;
      if (bPass !== aPass) return bPass - aPass;
      if (b.review.rating !== a.review.rating) return b.review.rating - a.review.rating;
      return b.review.comment.length - a.review.comment.length;
    })
    .slice(0, maxComments);
}

function purgeAppReferencesFromLocalConfig(db: Awaited<ReturnType<typeof getSqliteDb>>, deletedIds: Set<string>): void {
  if (deletedIds.size === 0) return;
  try {
    const cfg = readStoreConfigRow(db);
    const nextFeatured = (cfg.featuredIds || []).filter((id) => !deletedIds.has(id));
    const nextTrending = (cfg.trendingItems || []).filter((item) => !deletedIds.has(item.appId));
    const nextOffers = (cfg.offers || [])
      .filter((offer) => !deletedIds.has(offer.appId))
      .map((offer) => ({
        ...offer,
        eligibleAppIds: (offer.eligibleAppIds || []).filter((id) => !deletedIds.has(id)),
      }));
    db.run(
      `UPDATE store_config SET
        featured_ids_json = ?,
        trending_items_json = ?,
        offers_json = ?,
        updated_at = ?
       WHERE id = 'main'`,
      [
        JSON.stringify(nextFeatured),
        JSON.stringify(nextTrending),
        JSON.stringify(nextOffers),
        new Date().toISOString(),
      ]
    );
  } catch {
    // Non-fatal if store_config is not yet initialized
  }
}

export async function deleteStoreApp(appId: string): Promise<void> {
  await deleteCloudApp(appId);
  const db = await getSqliteDb();
  db.run('BEGIN TRANSACTION');
  try {
    db.run('DELETE FROM releases WHERE app_id = ?', [appId]);
    db.run('DELETE FROM reviews WHERE app_id = ?', [appId]);
    db.run('DELETE FROM reports WHERE app_id = ?', [appId]);
    db.run('DELETE FROM user_downloads WHERE app_id = ?', [appId]);
    db.run('DELETE FROM user_bookmarks WHERE app_id = ?', [appId]);
    db.run('DELETE FROM user_unlocked_apps WHERE app_id = ?', [appId]);
    db.run('DELETE FROM pre_registrations WHERE app_id = ?', [appId]);
    db.run('DELETE FROM apps WHERE id = ?', [appId]);
    purgeAppReferencesFromLocalConfig(db, new Set([appId]));
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
  await persistSqliteDb();
  clearStorefrontCache();
}

export async function deleteDraftApps(cloudApps?: StoreApp[]): Promise<number> {
  const db = await getSqliteDb();
  const localDrafts = queryRows<Record<string, SqlValue>>(
    db,
    "SELECT id FROM apps WHERE status = 'draft' OR status = 'unpublished'"
  ).map((d) => String(d.id));
  const cloudDraftIds = (cloudApps || [])
    .filter((a) => !a.isSamplePreview && (a.status === 'draft' || a.status === 'unpublished'))
    .map((a) => a.id);
  const allDraftIds = Array.from(new Set([...localDrafts, ...cloudDraftIds]));
  if (allDraftIds.length === 0) return 0;

  for (const id of allDraftIds) {
    await deleteCloudApp(id);
  }

  db.run('BEGIN TRANSACTION');
  try {
    for (const id of allDraftIds) {
      db.run('DELETE FROM releases WHERE app_id = ?', [id]);
      db.run('DELETE FROM reviews WHERE app_id = ?', [id]);
      db.run('DELETE FROM reports WHERE app_id = ?', [id]);
      db.run('DELETE FROM user_downloads WHERE app_id = ?', [id]);
      db.run('DELETE FROM user_bookmarks WHERE app_id = ?', [id]);
      db.run('DELETE FROM user_unlocked_apps WHERE app_id = ?', [id]);
      db.run('DELETE FROM pre_registrations WHERE app_id = ?', [id]);
      db.run('DELETE FROM apps WHERE id = ?', [id]);
    }
    purgeAppReferencesFromLocalConfig(db, new Set(allDraftIds));
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
  await persistSqliteDb();
  clearStorefrontCache();
  return allDraftIds.length;
}

// ---------------------------------------------------------
// Reviews & Ratings
// ---------------------------------------------------------
export async function fetchAppReviews(appId: string): Promise<AppReview[]> {
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM reviews WHERE app_id = ? ORDER BY updated_at DESC',
    [appId]
  );
  const localReviews = rows.map(rowToReview);
  const cloudReviews = await fetchCloudReviews(appId);
  if (!cloudReviews || cloudReviews.length === 0) return localReviews;
  const byUser = new Map<string, AppReview>();
  for (const r of localReviews) byUser.set(r.userId, r);
  for (const r of cloudReviews) byUser.set(r.userId, r);
  return Array.from(byUser.values()).sort((a, b) =>
    String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
  );
}

export async function saveAppReview(
  appId: string,
  user: StoreUser,
  rating: number,
  comment: string,
  isPassSubscriberOverride?: boolean
): Promise<void> {
  const clamped = Math.max(1, Math.min(5, Math.round(rating)));
  const cleanComment = sanitizeString(comment, FIELD_LIMITS.reviewCommentMax);
  const cleanName = sanitizeString(user.displayName || 'Store Member', FIELD_LIMITS.displayNameMax);
  const cleanPhoto = FIELD_PATTERNS.httpOrEmpty.test(user.photoURL || '')
    ? (user.photoURL || '').slice(0, FIELD_LIMITS.urlMax)
    : '';
  const now = new Date().toISOString();
  const db = await getSqliteDb();
  const activePass =
    Boolean(isPassSubscriberOverride) || isStudioPassActive(await fetchUserStudioPassExpiry(user.uid));
  const existing = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT id FROM reviews WHERE app_id = ? AND user_id = ?',
    [appId, user.uid]
  );
  if (existing) {
    db.run(
      'UPDATE reviews SET rating = ?, comment = ?, user_name = ?, user_photo = ?, is_pass_subscriber = ?, updated_at = ? WHERE app_id = ? AND user_id = ?',
      [clamped, cleanComment, cleanName, cleanPhoto, activePass ? 1 : 0, now, appId, user.uid]
    );
  } else {
    db.run(
      `INSERT INTO reviews (
        id, app_id, user_id, user_name, user_photo, rating, comment, is_pass_subscriber, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [user.uid, appId, user.uid, cleanName, cleanPhoto, clamped, cleanComment, activePass ? 1 : 0, now, now]
    );
  }
  await persistSqliteDb();
  upsertCloudReview(appId, clamped, cleanComment, cleanName, cleanPhoto, activePass).catch(() => {});
}

export async function deleteAppReview(appId: string, reviewUserId: string): Promise<void> {
  const db = await getSqliteDb();
  db.run('DELETE FROM reviews WHERE app_id = ? AND user_id = ?', [appId, reviewUserId]);
  await persistSqliteDb();
  deleteCloudReview(appId, reviewUserId).catch(() => {});
}

// ---------------------------------------------------------
// Moderation Reports
// ---------------------------------------------------------
export async function submitAppReport(
  app: StoreApp,
  user: StoreUser,
  reason: ReportReason,
  details: string
): Promise<void> {
  const reportId = `rep-${app.id}-${Date.now()}`;
  const now = new Date().toISOString();
  const db = await getSqliteDb();
  db.run(
    `INSERT INTO reports (
      id, app_id, app_title, app_owner_id, reporter_id, reporter_email,
      reason, details, status, resolution_note, reviewed_by, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      reportId,
      app.id,
      sanitizeString(app.title, FIELD_LIMITS.titleMax),
      sanitizeString(app.ownerId || 'studio-store-seed', 128),
      user.uid,
      sanitizeString(user.email || '', FIELD_LIMITS.emailMax),
      reason,
      sanitizeString(details, FIELD_LIMITS.reportDetailsMax),
      'open',
      '',
      '',
      now,
      now,
    ]
  );
  await persistSqliteDb();
  submitCloudReport(reportId, app, reason, details).catch(() => {});
}

export async function submitReviewReport(
  app: StoreApp,
  review: AppReview,
  user: StoreUser,
  details: string
): Promise<void> {
  const snippet = review.comment ? ` — "${review.comment.slice(0, 220)}"` : '';
  const summary = `Reported review by ${review.userName} (${review.rating}/5)${snippet}${
    details.trim() ? `\nReporter note: ${details.trim()}` : ''
  }`;
  await submitAppReport(app, user, 'abusive_review', summary);
}

export async function fetchAllReports(): Promise<AppReport[]> {
  const cloudReports = await fetchCloudReports();
  if (cloudReports !== null) return cloudReports;
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM reports ORDER BY created_at DESC LIMIT 100'
  );
  return rows.map(rowToReport);
}

export async function fetchDeveloperReports(uid: string): Promise<AppReport[]> {
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM reports WHERE app_owner_id = ? ORDER BY created_at DESC LIMIT 60',
    [uid]
  );
  return rows.map(rowToReport);
}

export async function resolveReport(
  reportId: string,
  status: ReportStatus,
  resolutionNote: string,
  reviewerUid: string
): Promise<void> {
  await resolveCloudReport(reportId, status, resolutionNote);
  const db = await getSqliteDb();
  db.run(
    'UPDATE reports SET status = ?, resolution_note = ?, reviewed_by = ?, updated_at = ? WHERE id = ?',
    [
      status,
      sanitizeString(resolutionNote, FIELD_LIMITS.noteMax),
      reviewerUid,
      new Date().toISOString(),
      reportId,
    ]
  );
  await persistSqliteDb();
}

// ---------------------------------------------------------
// Developer Profiles & Approval
// ---------------------------------------------------------
export async function fetchMyDeveloperProfile(uid: string): Promise<DeveloperProfile | null> {
  const cloudProf = await fetchCloudDeveloperProfile(uid);
  if (cloudProf) return cloudProf;
  const db = await getSqliteDb();
  const row = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT * FROM developer_profiles WHERE uid = ?',
    [uid]
  );
  return row ? rowToDevProfile(row) : null;
}

export async function fetchAllDeveloperProfiles(): Promise<DeveloperProfile[]> {
  const cloudList = await fetchCloudAllDeveloperProfiles();
  if (cloudList !== null) return cloudList;
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM developer_profiles ORDER BY updated_at DESC LIMIT 100'
  );
  return rows.map(rowToDevProfile);
}

export async function fetchRegisteredUsers(): Promise<RegisteredUserRecord[]> {
  const merged = new Map<string, RegisteredUserRecord>();
  const emailToKey = new Map<string, string>();

  const upsert = (entry: RegisteredUserRecord) => {
    const cleanEmail = entry.email.trim().toLowerCase();
    const existingKey = merged.has(entry.uid)
      ? entry.uid
      : cleanEmail && emailToKey.has(cleanEmail)
      ? emailToKey.get(cleanEmail)!
      : '';
    if (!existingKey) {
      merged.set(entry.uid, entry);
      if (cleanEmail) emailToKey.set(cleanEmail, entry.uid);
      return;
    }
    const prev = merged.get(existingKey)!;
    const preferCloud = entry.source === 'cloud' && prev.source === 'local';
    merged.set(existingKey, {
      uid: preferCloud ? entry.uid : prev.uid || entry.uid,
      email: prev.email || entry.email,
      displayName: (preferCloud ? entry.displayName : prev.displayName) || entry.displayName || prev.displayName,
      photoURL: (preferCloud ? entry.photoURL : prev.photoURL) || entry.photoURL || prev.photoURL,
      createdAt: entry.createdAt < prev.createdAt ? entry.createdAt : prev.createdAt,
      updatedAt: entry.updatedAt > prev.updatedAt ? entry.updatedAt : prev.updatedAt,
      source: preferCloud ? 'cloud' : prev.source,
    });
    if (cleanEmail) emailToKey.set(cleanEmail, existingKey);
  };

  const cloudUsers = await fetchCloudRegisteredUsers().catch(() => null);
  if (cloudUsers) {
    for (const u of cloudUsers) upsert(u);
  }

  try {
    const db = await getSqliteDb();
    const rows = queryRows<Record<string, SqlValue>>(
      db,
      'SELECT uid, email, display_name, photo_url, created_at, updated_at FROM users ORDER BY updated_at DESC LIMIT 500'
    );
    for (const r of rows) {
      const uid = String(r.uid || '').trim();
      const email = String(r.email || '').trim().toLowerCase();
      if (!uid && !email) continue;
      upsert({
        uid: uid || email,
        email,
        displayName: String(r.display_name || '').trim() || (email ? email.split('@')[0] : 'Store Member'),
        photoURL: String(r.photo_url || '').trim(),
        createdAt: String(r.created_at || new Date().toISOString()),
        updatedAt: String(r.updated_at || new Date().toISOString()),
        source: 'local',
      });
    }
  } catch {
    // Non-fatal SQLite read fallback
  }

  return Array.from(merged.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function submitDeveloperProfile(
  user: StoreUser,
  input: {
    displayName: string;
    studioName: string;
    contactEmail: string;
    website: string;
    bio: string;
  }
): Promise<void> {
  const websiteTrimmed = input.website.trim();
  if (websiteTrimmed && !FIELD_PATTERNS.httpOrEmpty.test(websiteTrimmed)) {
    throw new Error('Website must start with https:// or http:// (or stay empty).');
  }
  if (!input.studioName.trim()) {
    throw new Error('Studio or publisher name is required.');
  }
  if (!input.contactEmail.trim() || !input.contactEmail.includes('@')) {
    throw new Error('Enter a valid contact email.');
  }

  await syncCloudDeveloperProfile(input);

  const now = new Date().toISOString();
  const db = await getSqliteDb();
  const existing = await fetchMyDeveloperProfile(user.uid);
  if (!existing) {
    db.run(
      `INSERT OR REPLACE INTO developer_profiles (
        uid, email, display_name, studio_name, contact_email, website, bio,
        status, admin_note, reviewed_by, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        user.uid,
        sanitizeString(user.email || input.contactEmail, FIELD_LIMITS.emailMax),
        sanitizeString(input.displayName || user.displayName || 'Developer', FIELD_LIMITS.displayNameMax),
        sanitizeString(input.studioName, FIELD_LIMITS.studioNameMax),
        sanitizeString(input.contactEmail, FIELD_LIMITS.emailMax),
        sanitizeString(websiteTrimmed, FIELD_LIMITS.urlMax),
        sanitizeString(input.bio, FIELD_LIMITS.bioMax),
        'pending',
        '',
        '',
        now,
        now,
      ]
    );
  } else {
    if (existing.status === 'revoked') {
      throw new Error('Developer access has been revoked by an administrator.');
    }
    const nextStatus: DeveloperStatus = existing.status === 'rejected' ? 'pending' : existing.status;
    db.run(
      `INSERT OR REPLACE INTO developer_profiles (
        uid, email, display_name, studio_name, contact_email, website, bio,
        status, admin_note, reviewed_by, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        user.uid,
        existing.email,
        sanitizeString(input.displayName || existing.displayName, FIELD_LIMITS.displayNameMax),
        sanitizeString(input.studioName, FIELD_LIMITS.studioNameMax),
        sanitizeString(input.contactEmail, FIELD_LIMITS.emailMax),
        sanitizeString(websiteTrimmed, FIELD_LIMITS.urlMax),
        sanitizeString(input.bio, FIELD_LIMITS.bioMax),
        nextStatus,
        existing.adminNote,
        existing.reviewedBy,
        String(existing.createdAt || now),
        now,
      ]
    );
  }
  await persistSqliteDb();
}

export async function reviewDeveloperProfile(
  uid: string,
  status: DeveloperStatus,
  adminNote: string,
  reviewerUid: string
): Promise<void> {
  await reviewCloudDeveloperProfile(uid, status, adminNote);
  const db = await getSqliteDb();
  db.run(
    'UPDATE developer_profiles SET status = ?, admin_note = ?, reviewed_by = ?, updated_at = ? WHERE uid = ?',
    [
      status,
      sanitizeString(adminNote, FIELD_LIMITS.noteMax),
      reviewerUid,
      new Date().toISOString(),
      uid,
    ]
  );
  await persistSqliteDb();
}

// ---------------------------------------------------------
// User Downloads, Bookmarks & Diamonds
// ---------------------------------------------------------
export async function recordUserDownload(
  app: StoreApp,
  user: StoreUser | null
): Promise<boolean> {
  if (app.isSamplePreview) return false;
  const db = await getSqliteDb();
  const dlId = `${app.id}-${Date.now()}`;
  const now = new Date().toISOString();
  const dayKey = now.slice(0, 10);
  db.run(`
    CREATE TABLE IF NOT EXISTS app_daily_downloads (
      app_id TEXT NOT NULL,
      day TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (app_id, day)
    )
  `);
  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      'UPDATE apps SET download_count = download_count + 1, updated_at = ? WHERE id = ?',
      [now, app.id]
    );
    db.run(
      `INSERT INTO app_daily_downloads (app_id, day, count)
       VALUES (?,?,1)
       ON CONFLICT(app_id, day) DO UPDATE SET count = count + 1`,
      [app.id, dayKey]
    );
    if (user) {
      db.run(
        `INSERT INTO user_downloads (id, app_id, app_title, version, category, user_id, downloaded_at)
         VALUES (?,?,?,?,?,?,?)`,
        [
          dlId,
          app.id,
          sanitizeString(app.title, FIELD_LIMITS.titleMax),
          sanitizeString(app.currentVersion, FIELD_LIMITS.versionMax),
          app.category,
          user.uid,
          now,
        ]
      );
    }
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    console.warn('Download log skipped:', err);
    return false;
  }
  await persistSqliteDb();
  incrementCloudDownloadCount(app.id).catch(() => {});
  if (user && hasCloudAuthSession() && isOnlineWithDb()) {
    syncCloudUserDownload(user.uid, {
      id: dlId,
      appId: app.id,
      appTitle: sanitizeString(app.title, FIELD_LIMITS.titleMax),
      version: sanitizeString(app.currentVersion, FIELD_LIMITS.versionMax),
      category: app.category,
      userId: user.uid,
      downloadedAt: now,
    }).catch(() => {});
  }
  return true;
}

function buildUtcDateRange(days: number): string[] {
  const result: string[] = [];
  const today = new Date();
  const baseUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  for (let i = days - 1; i >= 0; i--) {
    result.push(new Date(baseUtc - i * 86_400_000).toISOString().slice(0, 10));
  }
  return result;
}

function formatShortDayLabel(dateKey: string): string {
  const parsed = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateKey.slice(5);
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export async function fetchDownloadStatistics(
  apps: StoreApp[],
  options: { days?: number } = {}
): Promise<DownloadStatisticsReport> {
  const days = Math.max(7, Math.min(30, Math.floor(options.days || 30)));
  const dateKeys = buildUtcDateRange(days);
  const todayKey = dateKeys[dateKeys.length - 1];
  const yesterdayKey = dateKeys[dateKeys.length - 2] || todayKey;
  const last7Set = new Set(dateKeys.slice(-7));
  const last30Set = new Set(dateKeys);

  const realApps = apps.filter((a) => !a.isSamplePreview);
  const perAppDaily = new Map<string, Record<string, number>>();
  const perAppReviews = new Map<string, { count: number; sum: number }>();

  for (const app of realApps) {
    perAppDaily.set(app.id, {});
    perAppReviews.set(app.id, { count: 0, sum: 0 });
  }

  let hasLocal = false;
  let hasCloud = false;

  // Local SQLite daily counts + reviews
  try {
    const db = await getSqliteDb();
    db.run(`
      CREATE TABLE IF NOT EXISTS app_daily_downloads (
        app_id TEXT NOT NULL,
        day TEXT NOT NULL,
        count INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (app_id, day)
      )
    `);
    const sinceDay = dateKeys[0];
    const dailyRows = queryRows<Record<string, SqlValue>>(
      db,
      'SELECT app_id, day, count FROM app_daily_downloads WHERE day >= ?',
      [sinceDay]
    );
    for (const row of dailyRows) {
      const id = String(row.app_id || '');
      const day = String(row.day || '');
      const count = Math.max(0, Math.floor(Number(row.count || 0)));
      const target = perAppDaily.get(id);
      if (target && count > 0) {
        target[day] = Math.max(target[day] || 0, count);
        hasLocal = true;
      }
    }

    const revRows = queryRows<Record<string, SqlValue>>(
      db,
      'SELECT app_id, COUNT(*) AS cnt, COALESCE(SUM(rating), 0) AS total_rating FROM reviews GROUP BY app_id'
    );
    for (const row of revRows) {
      const id = String(row.app_id || '');
      if (perAppReviews.has(id)) {
        perAppReviews.set(id, {
          count: Math.max(0, Math.floor(Number(row.cnt || 0))),
          sum: Math.max(0, Number(row.total_rating || 0)),
        });
      }
    }
  } catch {
    // Non-blocking fallback
  }

  // Cloud Firestore daily stats & reviews (bounded to top 25 apps to stay quota-friendly)
  if (isOnlineWithDb() && hasCloudAuthSession() && realApps.length > 0) {
    const boundedApps = [...realApps]
      .sort((a, b) => (b.downloadCount || 0) - (a.downloadCount || 0))
      .slice(0, 25);

    const results = await Promise.allSettled(
      boundedApps.map(async (app) => {
        const [daily, reviews] = await Promise.all([
          fetchCloudDailyStats(app.id, days),
          fetchCloudReviews(app.id),
        ]);
        return { appId: app.id, daily, reviews };
      })
    );

    for (const r of results) {
      if (r.status !== 'fulfilled') continue;
      const { appId, daily, reviews } = r.value;
      if (daily !== null) {
        hasCloud = true;
        const target = perAppDaily.get(appId) || {};
        for (const entry of daily) {
          if (entry.date >= dateKeys[0] && entry.count > 0) {
            target[entry.date] = Math.max(target[entry.date] || 0, entry.count);
          }
        }
        perAppDaily.set(appId, target);
      }
      if (reviews && reviews.length > 0) {
        const sum = reviews.reduce((acc, rev) => acc + Math.max(1, Math.min(5, rev.rating)), 0);
        perAppReviews.set(appId, { count: reviews.length, sum });
      }
    }
  }

  const dailyTotals = new Map<string, number>();
  for (const key of dateKeys) dailyTotals.set(key, 0);

  const perApp: Record<string, AppDownloadStats> = {};
  let totalToday = 0;
  let totalYesterday = 0;
  let total7d = 0;
  let total30d = 0;
  let totalAllTime = 0;
  let totalReviews = 0;
  let totalRatingSum = 0;

  for (const app of realApps) {
    const dailyMap = perAppDaily.get(app.id) || {};
    let app7d = 0;
    let app30d = 0;
    for (const [day, count] of Object.entries(dailyMap)) {
      if (last30Set.has(day)) {
        app30d += count;
        dailyTotals.set(day, (dailyTotals.get(day) || 0) + count);
      }
      if (last7Set.has(day)) {
        app7d += count;
      }
    }
    const appToday = dailyMap[todayKey] || 0;
    const appYesterday = dailyMap[yesterdayKey] || 0;
    const total = Math.max(0, Math.floor(app.downloadCount || 0));
    const rev = perAppReviews.get(app.id) || { count: 0, sum: 0 };

    perApp[app.id] = {
      appId: app.id,
      today: appToday,
      yesterday: appYesterday,
      last7d: app7d,
      last30d: app30d,
      total,
      reviewCount: rev.count,
      avgRating: rev.count > 0 ? Number((rev.sum / rev.count).toFixed(1)) : 0,
      daily: dailyMap,
    };

    totalToday += appToday;
    totalYesterday += appYesterday;
    total7d += app7d;
    total30d += app30d;
    totalAllTime += total;
    totalReviews += rev.count;
    totalRatingSum += rev.sum;
  }

  const dailySeries: DailyStatPoint[] = dateKeys.map((date) => ({
    date,
    label: formatShortDayLabel(date),
    downloads: dailyTotals.get(date) || 0,
  }));

  const source: 'cloud' | 'local' | 'hybrid' =
    hasCloud && hasLocal ? 'hybrid' : hasCloud ? 'cloud' : 'local';

  return {
    dailySeries,
    perApp,
    totalToday,
    totalYesterday,
    total7d,
    total30d,
    totalAllTime,
    totalReviews,
    averageRating: totalReviews > 0 ? Number((totalRatingSum / totalReviews).toFixed(1)) : 0,
    source,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchUserLibrary(uid: string): Promise<{
  downloads: UserDownload[];
  bookmarks: UserBookmark[];
}> {
  const db = await getSqliteDb();
  const dlRows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM user_downloads WHERE user_id = ? ORDER BY downloaded_at DESC LIMIT 80',
    [uid]
  );
  const bmRows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM user_bookmarks WHERE user_id = ? ORDER BY created_at DESC LIMIT 80',
    [uid]
  );
  const localBookmarks: UserBookmark[] = bmRows.map((r) => ({
    appId: String(r.app_id || ''),
    appTitle: String(r.app_title || ''),
    category: (r.category === 'tools' || r.category === 'games' ? r.category : 'apps') as AppCategory,
    version: String(r.version || ''),
    userId: String(r.user_id || uid),
    createdAt: String(r.created_at || ''),
  }));
  const [cloudBookmarks, cloudDownloads] = await Promise.all([
    fetchCloudBookmarks(uid),
    fetchCloudUserDownloads(uid),
  ]);
  const bmByAppId = new Map<string, UserBookmark>();
  for (const bm of localBookmarks) bmByAppId.set(bm.appId, bm);
  if (cloudBookmarks) {
    for (const bm of cloudBookmarks) bmByAppId.set(bm.appId, bm);
  }

  const localDownloads: UserDownload[] = dlRows.map((r) => ({
    id: String(r.id || ''),
    appId: String(r.app_id || ''),
    appTitle: String(r.app_title || ''),
    version: String(r.version || ''),
    category: (r.category === 'tools' || r.category === 'games' ? r.category : 'apps') as AppCategory,
    userId: String(r.user_id || uid),
    downloadedAt: String(r.downloaded_at || ''),
  }));
  const dlById = new Map<string, UserDownload>();
  for (const dl of localDownloads) dlById.set(dl.id, dl);
  if (cloudDownloads) {
    for (const dl of cloudDownloads) dlById.set(dl.id, dl);
  }
  const mergedDownloads = Array.from(dlById.values())
    .sort((a, b) => String(b.downloadedAt || '').localeCompare(String(a.downloadedAt || '')))
    .slice(0, 80);

  return {
    downloads: mergedDownloads,
    bookmarks: Array.from(bmByAppId.values()),
  };
}

export async function fetchUserDiamonds(uid: string | null): Promise<{
  summary: DiamondSummary | null;
  claims: DiamondClaim[];
}> {
  if (!uid) {
    return { summary: null, claims: [] };
  }
  const db = await getSqliteDb();
  const sumRow = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT * FROM reward_summaries WHERE user_id = ?',
    [uid]
  );
  const claimRows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM diamond_claims WHERE user_id = ? ORDER BY claimed_at DESC LIMIT 80',
    [uid]
  );
  const localSummary: DiamondSummary | null = sumRow
    ? {
        userId: String(sumRow.user_id || uid),
        diamonds: Number(sumRow.diamonds || 0),
        totalEarned: Number(sumRow.total_earned || 0),
        downloadsRewarded: Number(sumRow.downloads_rewarded || 0),
        lastClaimId: String(sumRow.last_claim_id || ''),
        createdAt: String(sumRow.created_at || ''),
        updatedAt: String(sumRow.updated_at || ''),
      }
    : null;
  const localClaims: DiamondClaim[] = claimRows.map((r) => ({
    id: String(r.id || ''),
    userId: String(r.user_id || uid),
    appId: String(r.app_id || ''),
    appTitle: String(r.app_title || ''),
    version: String(r.version || ''),
    amount: Number(r.amount || 0),
    claimedAt: String(r.claimed_at || ''),
  }));

  const cloud = await fetchCloudUserDiamonds(uid);
  if (cloud && (cloud.summary || cloud.claims.length > 0)) {
    const now = new Date().toISOString();
    const chosenSummary = cloud.summary || localSummary;
    const claimById = new Map<string, DiamondClaim>();
    for (const c of localClaims) claimById.set(c.id, c);
    for (const c of cloud.claims) claimById.set(c.id, c);
    const mergedClaims = Array.from(claimById.values())
      .sort((a, b) => String(b.claimedAt || '').localeCompare(String(a.claimedAt || '')))
      .slice(0, 80);

    db.run('BEGIN TRANSACTION');
    try {
      if (cloud.summary) {
        db.run(
          `INSERT OR REPLACE INTO reward_summaries (
            user_id, diamonds, total_earned, downloads_rewarded, last_claim_id, created_at, updated_at
          ) VALUES (?,?,?,?,?,?,?)`,
          [
            uid,
            cloud.summary.diamonds,
            cloud.summary.totalEarned,
            cloud.summary.downloadsRewarded,
            cloud.summary.lastClaimId || '',
            String(cloud.summary.createdAt || now),
            String(cloud.summary.updatedAt || now),
          ]
        );
      }
      for (const c of cloud.claims) {
        db.run(
          `INSERT OR REPLACE INTO diamond_claims (id, user_id, app_id, app_title, version, amount, claimed_at)
           VALUES (?,?,?,?,?,?,?)`,
          [
            c.id,
            uid,
            c.appId,
            c.appTitle,
            c.version,
            c.amount,
            String(c.claimedAt || now),
          ]
        );
      }
      db.run('COMMIT');
      await persistSqliteDb();
    } catch {
      db.run('ROLLBACK');
    }

    return { summary: chosenSummary, claims: mergedClaims };
  }

  return { summary: localSummary, claims: localClaims };
}

export async function awardDownloadDiamonds(
  app: StoreApp,
  version: string,
  user: StoreUser | null
): Promise<{
  awarded: boolean;
  diamonds: number;
  claimId: string;
  amount: number;
  requiresAuth?: boolean;
}> {
  if (!user) {
    return {
      awarded: false,
      diamonds: 0,
      claimId: '',
      amount: 0,
      requiresAuth: true,
    };
  }
  const claimId = buildDiamondClaimId(app.id, version);
  const activePass = isStudioPassActive(await fetchUserStudioPassExpiry(user.uid));
  const rewardAmount = getAppDownloadReward(app, activePass);
  const db = await getSqliteDb();
  const existingSum = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT diamonds, total_earned, downloads_rewarded FROM reward_summaries WHERE user_id = ?',
    [user.uid]
  );
  const currentBalance = Number(existingSum?.diamonds || 0);
  const existingClaim = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT id FROM diamond_claims WHERE user_id = ? AND id = ?',
    [user.uid, claimId]
  );
  if (existingClaim) {
    return { awarded: false, diamonds: currentBalance, claimId, amount: rewardAmount };
  }

  const cloudRes = await commitCloudDiamondMutation({
    uid: user.uid,
    claimId,
    appId: app.id,
    appTitle: app.title,
    version,
    amount: rewardAmount,
    countAsRewarded: true,
  });

  if (cloudRes.alreadyClaimed) {
    return {
      awarded: false,
      diamonds: cloudRes.diamonds ?? currentBalance,
      claimId,
      amount: rewardAmount,
    };
  }

  const nextBalance =
    cloudRes.synced && typeof cloudRes.diamonds === 'number'
      ? cloudRes.diamonds
      : currentBalance + rewardAmount;
  const nextTotal =
    cloudRes.synced && typeof cloudRes.totalEarned === 'number'
      ? cloudRes.totalEarned
      : Number(existingSum?.total_earned || 0) + rewardAmount;
  const nextCount =
    cloudRes.synced && typeof cloudRes.downloadsRewarded === 'number'
      ? cloudRes.downloadsRewarded
      : Number(existingSum?.downloads_rewarded || 0) + 1;

  const now = new Date().toISOString();
  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      `INSERT OR REPLACE INTO diamond_claims (id, user_id, app_id, app_title, version, amount, claimed_at)
       VALUES (?,?,?,?,?,?,?)`,
      [
        claimId,
        user.uid,
        sanitizeString(app.id, FIELD_LIMITS.appIdMax),
        sanitizeString(app.title, FIELD_LIMITS.titleMax),
        sanitizeString(version, FIELD_LIMITS.versionMax),
        rewardAmount,
        now,
      ]
    );
    if (existingSum) {
      db.run(
        `UPDATE reward_summaries SET
          diamonds = ?,
          total_earned = ?,
          downloads_rewarded = ?,
          last_claim_id = ?,
          updated_at = ?
        WHERE user_id = ?`,
        [nextBalance, nextTotal, nextCount, claimId, now, user.uid]
      );
    } else {
      db.run(
        `INSERT INTO reward_summaries (
          user_id, diamonds, total_earned, downloads_rewarded, last_claim_id, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?)`,
        [user.uid, nextBalance, nextTotal, nextCount, claimId, now, now]
      );
    }
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    console.warn('Diamond claim skipped:', err);
    return { awarded: false, diamonds: currentBalance, claimId, amount: rewardAmount };
  }
  await persistSqliteDb();
  return {
    awarded: true,
    diamonds: nextBalance,
    claimId,
    amount: rewardAmount,
  };
}

// ---------------------------------------------------------
// Daily +10 Diamonds, Special Diamond Apps & Ranking Leaderboard
// ---------------------------------------------------------
export async function claimDailyDiamonds(
  user: StoreUser | null
): Promise<{
  awarded: boolean;
  diamonds: number;
  totalEarned: number;
  amount: number;
  claim?: DiamondClaim;
  alreadyClaimed?: boolean;
  requiresAuth?: boolean;
}> {
  if (!user) {
    return {
      awarded: false,
      requiresAuth: true,
      diamonds: 0,
      totalEarned: 0,
      amount: DIAMONDS_DAILY_BONUS,
    };
  }

  const dateKey = getTodayDateKey();
  const claimId = buildDailyClaimId(dateKey);
  const legacyId = buildDiamondClaimId('daily-bonus', dateKey);
  const passActive = isStudioPassActive(await fetchUserStudioPassExpiry(user.uid));
  const bonusAmount = getEffectiveDailyBonus(passActive);

  await fetchUserDiamonds(user.uid);
  const db = await getSqliteDb();
  const existingSum = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT diamonds, total_earned, downloads_rewarded FROM reward_summaries WHERE user_id = ?',
    [user.uid]
  );
  const currentBalance = Number(existingSum?.diamonds || 0);
  const currentTotal = Number(existingSum?.total_earned || 0);

  const existingClaim = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT id FROM diamond_claims WHERE user_id = ? AND (id = ? OR id = ?)',
    [user.uid, claimId, legacyId]
  );
  if (existingClaim) {
    return {
      awarded: false,
      alreadyClaimed: true,
      diamonds: currentBalance,
      totalEarned: currentTotal,
      amount: bonusAmount,
    };
  }

  const claimTitle = passActive ? 'Pass 2× Daily Check-in' : 'Daily Diamond Check-in';
  const cloudRes = await commitCloudDiamondMutation({
    uid: user.uid,
    claimId,
    appId: 'daily_checkin',
    appTitle: claimTitle,
    version: dateKey,
    amount: bonusAmount,
    countAsRewarded: true,
  });

  if (cloudRes.alreadyClaimed) {
    return {
      awarded: false,
      alreadyClaimed: true,
      diamonds: cloudRes.diamonds ?? currentBalance,
      totalEarned: cloudRes.totalEarned ?? currentTotal,
      amount: bonusAmount,
    };
  }

  const nextBalance =
    cloudRes.synced && typeof cloudRes.diamonds === 'number'
      ? cloudRes.diamonds
      : currentBalance + bonusAmount;
  const nextTotal =
    cloudRes.synced && typeof cloudRes.totalEarned === 'number'
      ? cloudRes.totalEarned
      : currentTotal + bonusAmount;
  const nextCount =
    cloudRes.synced && typeof cloudRes.downloadsRewarded === 'number'
      ? cloudRes.downloadsRewarded
      : Number(existingSum?.downloads_rewarded || 0) + 1;

  const now = new Date().toISOString();
  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      `INSERT OR REPLACE INTO diamond_claims (id, user_id, app_id, app_title, version, amount, claimed_at)
       VALUES (?,?,?,?,?,?,?)`,
      [claimId, user.uid, 'daily_checkin', claimTitle, dateKey, bonusAmount, now]
    );
    if (existingSum) {
      db.run(
        `UPDATE reward_summaries SET
          diamonds = ?,
          total_earned = ?,
          downloads_rewarded = ?,
          last_claim_id = ?,
          updated_at = ?
        WHERE user_id = ?`,
        [nextBalance, nextTotal, nextCount, claimId, now, user.uid]
      );
    } else {
      db.run(
        `INSERT INTO reward_summaries (
          user_id, diamonds, total_earned, downloads_rewarded, last_claim_id, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?)`,
        [user.uid, nextBalance, nextTotal, nextCount, claimId, now, now]
      );
    }
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    console.warn('Daily diamond claim skipped:', err);
    return {
      awarded: false,
      alreadyClaimed: true,
      diamonds: currentBalance,
      totalEarned: currentTotal,
      amount: bonusAmount,
    };
  }
  await persistSqliteDb();

  return {
    awarded: true,
    diamonds: nextBalance,
    totalEarned: nextTotal,
    amount: bonusAmount,
    claim: {
      id: claimId,
      userId: user.uid,
      appId: 'daily_checkin',
      appTitle: claimTitle,
      version: dateKey,
      amount: bonusAmount,
      claimedAt: now,
    },
  };
}

export async function claimStudioPassMonthlyGift(
  user: StoreUser | null
): Promise<{
  awarded: boolean;
  alreadyClaimed?: boolean;
  notSubscribed?: boolean;
  requiresAuth?: boolean;
  diamonds: number;
  totalEarned: number;
  amount: number;
  claim?: DiamondClaim;
}> {
  if (!user) {
    return {
      awarded: false,
      notSubscribed: true,
      requiresAuth: true,
      diamonds: 0,
      totalEarned: 0,
      amount: STUDIO_PASS_MONTHLY_GIFT,
    };
  }

  const passActive = isStudioPassActive(await fetchUserStudioPassExpiry(user.uid));
  if (!passActive) {
    const sum = (await fetchUserDiamonds(user.uid)).summary;
    return {
      awarded: false,
      notSubscribed: true,
      diamonds: sum?.diamonds ?? 0,
      totalEarned: sum?.totalEarned ?? 0,
      amount: STUDIO_PASS_MONTHLY_GIFT,
    };
  }

  const monthKey = getCurrentMonthKey();
  const claimId = buildPassMonthlyGiftClaimId(monthKey);
  const legacyId = buildDiamondClaimId('pass-monthly-gift', monthKey);
  await fetchUserDiamonds(user.uid);
  const db = await getSqliteDb();
  const existingSum = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT diamonds, total_earned, downloads_rewarded FROM reward_summaries WHERE user_id = ?',
    [user.uid]
  );
  const currentBalance = Number(existingSum?.diamonds || 0);
  const currentTotal = Number(existingSum?.total_earned || 0);

  const existingClaim = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT id FROM diamond_claims WHERE user_id = ? AND (id = ? OR id = ?)',
    [user.uid, claimId, legacyId]
  );
  if (existingClaim) {
    return {
      awarded: false,
      alreadyClaimed: true,
      diamonds: currentBalance,
      totalEarned: currentTotal,
      amount: STUDIO_PASS_MONTHLY_GIFT,
    };
  }

  const cloudRes = await commitCloudDiamondMutation({
    uid: user.uid,
    claimId,
    appId: 'studio_pass_gift',
    appTitle: 'Studio Pass Monthly Gift',
    version: monthKey,
    amount: STUDIO_PASS_MONTHLY_GIFT,
    countAsRewarded: true,
  });

  if (cloudRes.alreadyClaimed) {
    return {
      awarded: false,
      alreadyClaimed: true,
      diamonds: cloudRes.diamonds ?? currentBalance,
      totalEarned: cloudRes.totalEarned ?? currentTotal,
      amount: STUDIO_PASS_MONTHLY_GIFT,
    };
  }

  const nextBalance =
    cloudRes.synced && typeof cloudRes.diamonds === 'number'
      ? cloudRes.diamonds
      : currentBalance + STUDIO_PASS_MONTHLY_GIFT;
  const nextTotal =
    cloudRes.synced && typeof cloudRes.totalEarned === 'number'
      ? cloudRes.totalEarned
      : currentTotal + STUDIO_PASS_MONTHLY_GIFT;
  const nextCount =
    cloudRes.synced && typeof cloudRes.downloadsRewarded === 'number'
      ? cloudRes.downloadsRewarded
      : Number(existingSum?.downloads_rewarded || 0) + 1;

  const now = new Date().toISOString();
  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      `INSERT OR REPLACE INTO diamond_claims (id, user_id, app_id, app_title, version, amount, claimed_at)
       VALUES (?,?,?,?,?,?,?)`,
      [
        claimId,
        user.uid,
        'studio_pass_gift',
        'Studio Pass Monthly Gift',
        monthKey,
        STUDIO_PASS_MONTHLY_GIFT,
        now,
      ]
    );
    if (existingSum) {
      db.run(
        `UPDATE reward_summaries SET
          diamonds = ?,
          total_earned = ?,
          downloads_rewarded = ?,
          last_claim_id = ?,
          updated_at = ?
        WHERE user_id = ?`,
        [nextBalance, nextTotal, nextCount, claimId, now, user.uid]
      );
    } else {
      db.run(
        `INSERT INTO reward_summaries (
          user_id, diamonds, total_earned, downloads_rewarded, last_claim_id, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?)`,
        [user.uid, nextBalance, nextTotal, nextCount, claimId, now, now]
      );
    }
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    console.warn('Studio Pass monthly gift claim skipped:', err);
    return {
      awarded: false,
      alreadyClaimed: true,
      diamonds: currentBalance,
      totalEarned: currentTotal,
      amount: STUDIO_PASS_MONTHLY_GIFT,
    };
  }
  await persistSqliteDb();

  return {
    awarded: true,
    diamonds: nextBalance,
    totalEarned: nextTotal,
    amount: STUDIO_PASS_MONTHLY_GIFT,
    claim: {
      id: claimId,
      userId: user.uid,
      appId: 'studio_pass_gift',
      appTitle: 'Studio Pass Monthly Gift',
      version: monthKey,
      amount: STUDIO_PASS_MONTHLY_GIFT,
      claimedAt: now,
    },
  };
}

export async function fetchUnlockedAppIds(uid: string | null): Promise<Record<string, boolean>> {
  if (!uid) return {};
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT app_id FROM user_unlocked_apps WHERE user_id = ?',
    [uid]
  );
  const map: Record<string, boolean> = {};
  for (const r of rows) {
    const id = String(r.app_id || '');
    if (id) map[id] = true;
  }
  const cloudUnlocked = await fetchCloudUnlockedApps(uid);
  if (cloudUnlocked && cloudUnlocked.length > 0) {
    const now = new Date().toISOString();
    let changed = false;
    for (const id of cloudUnlocked) {
      if (!map[id]) {
        map[id] = true;
        db.run(
          `INSERT OR IGNORE INTO user_unlocked_apps (user_id, app_id, price_paid, unlocked_at)
           VALUES (?,?,?,?)`,
          [uid, id, 0, now]
        );
        changed = true;
      }
    }
    if (changed) await persistSqliteDb();
  }
  return map;
}

export async function purchaseAppWithDiamonds(
  app: StoreApp,
  user: StoreUser | null
): Promise<{
  unlocked: boolean;
  diamonds: number;
  reason?: 'insufficient' | 'already_unlocked' | 'auth_required';
}> {
  if (!user) {
    return { unlocked: false, diamonds: 0, reason: 'auth_required' };
  }
  const price = Math.max(0, Math.floor(app.diamondPrice || 0));
  const db = await getSqliteDb();

  const unlockedMap = await fetchUnlockedAppIds(user.uid);
  if (unlockedMap[app.id] || price <= 0) {
    return { unlocked: true, diamonds: 0, reason: 'already_unlocked' };
  }

  await fetchUserDiamonds(user.uid);
  const existingSum = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT diamonds FROM reward_summaries WHERE user_id = ?',
    [user.uid]
  );
  const currentBalance = Number(existingSum?.diamonds || 0);
  if (currentBalance < price) {
    return { unlocked: false, diamonds: currentBalance, reason: 'insufficient' };
  }

  const cleanAppKey = app.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 60) || 'app';
  const claimId = `unlock_${cleanAppKey}_${Date.now()}`.slice(0, 128);
  const cloudRes = await commitCloudDiamondMutation({
    uid: user.uid,
    claimId,
    appId: app.id,
    appTitle: `Unlocked: ${app.title}`,
    version: 'unlock',
    amount: -price,
    unlockApp: { appId: app.id, diamondPrice: price },
  });

  if (cloudRes.insufficient) {
    return {
      unlocked: false,
      diamonds: cloudRes.diamonds ?? currentBalance,
      reason: 'insufficient',
    };
  }

  const nextBalance =
    cloudRes.synced && typeof cloudRes.diamonds === 'number'
      ? cloudRes.diamonds
      : Math.max(0, currentBalance - price);
  const now = new Date().toISOString();

  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      `UPDATE reward_summaries SET
        diamonds = ?,
        last_claim_id = ?,
        updated_at = ?
      WHERE user_id = ?`,
      [nextBalance, claimId, now, user.uid]
    );
    db.run(
      `INSERT OR IGNORE INTO user_unlocked_apps (user_id, app_id, price_paid, unlocked_at)
       VALUES (?,?,?,?)`,
      [user.uid, app.id, price, now]
    );
    db.run(
      `INSERT OR REPLACE INTO diamond_claims (id, user_id, app_id, app_title, version, amount, claimed_at)
       VALUES (?,?,?,?,?,?,?)`,
      [
        claimId,
        user.uid,
        sanitizeString(app.id, FIELD_LIMITS.appIdMax),
        sanitizeString(`Unlocked: ${app.title}`, FIELD_LIMITS.titleMax),
        'unlock',
        -price,
        now,
      ]
    );
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    console.warn('Diamond app unlock failed:', err);
    return { unlocked: false, diamonds: currentBalance, reason: 'insufficient' };
  }
  await persistSqliteDb();
  return { unlocked: true, diamonds: nextBalance };
}

export async function fetchDiamondsLeaderboard(
  currentUser: StoreUser | null,
  _guestTotals?: { diamonds: number; totalEarned: number }
): Promise<DiamondRankEntry[]> {
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    `SELECT
      r.user_id AS uid,
      COALESCE(u.display_name, '') AS display_name,
      COALESCE(u.photo_url, '') AS photo_url,
      r.diamonds AS diamonds,
      r.total_earned AS total_earned
    FROM reward_summaries r
    LEFT JOIN users u ON u.uid = r.user_id
    WHERE r.user_id != 'guest'
    ORDER BY r.total_earned DESC, r.diamonds DESC
    LIMIT 50`
  );

  const byUid = new Map<
    string,
    { uid: string; displayName: string; photoURL: string; diamonds: number; totalEarned: number }
  >();

  for (const r of rows) {
    const uid = String(r.uid || '');
    if (!uid || uid === 'guest') continue;
    byUid.set(uid, {
      uid,
      displayName: String(r.display_name || 'Collector').trim() || 'Collector',
      photoURL: String(r.photo_url || ''),
      diamonds: Math.max(0, Number(r.diamonds || 0)),
      totalEarned: Math.max(0, Number(r.total_earned || 0)),
    });
  }

  const selfUid = currentUser?.uid || '';
  if (currentUser) {
    const existing = byUid.get(currentUser.uid);
    byUid.set(currentUser.uid, {
      uid: currentUser.uid,
      displayName: currentUser.displayName || existing?.displayName || 'You',
      photoURL: currentUser.photoURL || existing?.photoURL || '',
      diamonds: existing?.diamonds ?? 0,
      totalEarned: existing?.totalEarned ?? 0,
    });
  }

  const sorted = Array.from(byUid.values()).sort((a, b) => {
    if (b.totalEarned !== a.totalEarned) return b.totalEarned - a.totalEarned;
    if (b.diamonds !== a.diamonds) return b.diamonds - a.diamonds;
    if (selfUid && a.uid === selfUid) return -1;
    if (selfUid && b.uid === selfUid) return 1;
    return a.displayName.localeCompare(b.displayName);
  });

  return sorted.map((entry, idx) => {
    const tier = getDiamondTier(entry.totalEarned);
    return {
      uid: entry.uid,
      displayName: entry.displayName,
      photoURL: entry.photoURL,
      diamonds: entry.diamonds,
      totalEarned: entry.totalEarned,
      tierName: tier.name,
      tierNameAr: tier.nameAr,
      rank: idx + 1,
      isCurrentUser: Boolean(selfUid && entry.uid === selfUid),
    };
  });
}

// ---------------------------------------------------------
// Notifications & Offers State + Claims
// ---------------------------------------------------------
export async function fetchUserOfferStates(
  uid: string | null
): Promise<Record<string, UserOfferState>> {
  if (!uid) return {};
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM user_offer_states WHERE user_id = ?',
    [uid]
  );
  const map: Record<string, UserOfferState> = {};
  for (const r of rows) {
    const id = String(r.offer_id || '');
    if (!id) continue;
    map[id] = {
      offerId: id,
      saved: Number(r.saved) === 1,
      read: Number(r.is_read) === 1,
      dismissed: Number(r.dismissed) === 1,
      updatedAt: String(r.updated_at || ''),
    };
  }
  const cloudStates = await fetchCloudUserOfferStates(uid);
  if (cloudStates) {
    let changed = false;
    for (const [id, st] of Object.entries(cloudStates)) {
      map[id] = st;
      db.run(
        `INSERT OR REPLACE INTO user_offer_states (
          user_id, offer_id, saved, is_read, dismissed, updated_at
        ) VALUES (?,?,?,?,?,?)`,
        [uid, id, st.saved ? 1 : 0, st.read ? 1 : 0, st.dismissed ? 1 : 0, st.updatedAt || new Date().toISOString()]
      );
      changed = true;
    }
    if (changed) await persistSqliteDb();
  }
  return map;
}

export async function setUserOfferState(
  uid: string | null,
  offerId: string,
  patch: Partial<Pick<UserOfferState, 'saved' | 'read' | 'dismissed'>>
): Promise<UserOfferState> {
  if (!uid) {
    return {
      offerId,
      saved: false,
      read: false,
      dismissed: false,
      updatedAt: '',
    };
  }
  const db = await getSqliteDb();
  const existing = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT * FROM user_offer_states WHERE user_id = ? AND offer_id = ?',
    [uid, offerId]
  );
  const next: UserOfferState = {
    offerId,
    saved: patch.saved ?? (existing ? Number(existing.saved) === 1 : false),
    read: patch.read ?? (existing ? Number(existing.is_read) === 1 : false),
    dismissed: patch.dismissed ?? (existing ? Number(existing.dismissed) === 1 : false),
    updatedAt: new Date().toISOString(),
  };
  db.run(
    `INSERT OR REPLACE INTO user_offer_states (
      user_id, offer_id, saved, is_read, dismissed, updated_at
    ) VALUES (?,?,?,?,?,?)`,
    [
      uid,
      offerId,
      next.saved ? 1 : 0,
      next.read ? 1 : 0,
      next.dismissed ? 1 : 0,
      next.updatedAt,
    ]
  );
  await persistSqliteDb();
  syncCloudUserOfferState(uid, next).catch(() => {});
  return next;
}

export async function markAllOffersRead(
  uid: string | null,
  offerIds: string[]
): Promise<void> {
  if (!uid || offerIds.length === 0) return;
  const db = await getSqliteDb();
  const now = new Date().toISOString();
  const syncedList: UserOfferState[] = [];
  db.run('BEGIN TRANSACTION');
  try {
    for (const offerId of offerIds) {
      const existing = queryOne<Record<string, SqlValue>>(
        db,
        'SELECT saved, dismissed FROM user_offer_states WHERE user_id = ? AND offer_id = ?',
        [uid, offerId]
      );
      const next: UserOfferState = {
        offerId,
        saved: existing ? Number(existing.saved) === 1 : false,
        read: true,
        dismissed: existing ? Number(existing.dismissed) === 1 : false,
        updatedAt: now,
      };
      db.run(
        `INSERT OR REPLACE INTO user_offer_states (
          user_id, offer_id, saved, is_read, dismissed, updated_at
        ) VALUES (?,?,?,?,?,?)`,
        [uid, offerId, next.saved ? 1 : 0, 1, next.dismissed ? 1 : 0, now]
      );
      syncedList.push(next);
    }
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
  await persistSqliteDb();
  for (const st of syncedList) {
    syncCloudUserOfferState(uid, st).catch(() => {});
  }
}

export async function claimOfferReward(
  offer: StoreOfferItem,
  user: StoreUser | null
): Promise<{
  awarded: boolean;
  diamonds: number;
  claimId: string;
  claim?: DiamondClaim;
  requiresAuth?: boolean;
  expired?: boolean;
}> {
  if (!user) {
    return { awarded: false, diamonds: 0, claimId: '', requiresAuth: true };
  }
  if (isOfferExpired(offer)) {
    return { awarded: false, diamonds: 0, claimId: '', expired: true };
  }

  await setUserOfferState(user.uid, offer.id, { saved: true, read: true });
  const bonus = Math.max(0, Math.floor(offer.rewardDiamonds || 0));
  const cleanOfferId = offer.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80) || 'promo';
  const claimId = `offer_${cleanOfferId}`;
  const legacyClaimId = buildDiamondClaimId(`offer-${offer.id}`, 'reward');
  if (bonus <= 0) {
    return { awarded: false, diamonds: 0, claimId };
  }

  await fetchUserDiamonds(user.uid);
  const db = await getSqliteDb();
  const existingSum = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT diamonds, total_earned, downloads_rewarded FROM reward_summaries WHERE user_id = ?',
    [user.uid]
  );
  const currentBalance = Number(existingSum?.diamonds || 0);
  const existingClaim = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT id FROM diamond_claims WHERE user_id = ? AND (id = ? OR id = ?)',
    [user.uid, claimId, legacyClaimId]
  );
  if (existingClaim) {
    return { awarded: false, diamonds: currentBalance, claimId };
  }

  const cloudRes = await commitCloudDiamondMutation({
    uid: user.uid,
    claimId,
    appId: 'offer_reward',
    appTitle: offer.title,
    version: 'offer',
    amount: bonus,
    countAsRewarded: true,
  });

  if (cloudRes.alreadyClaimed) {
    return {
      awarded: false,
      diamonds: cloudRes.diamonds ?? currentBalance,
      claimId,
    };
  }

  const nextBalance =
    cloudRes.synced && typeof cloudRes.diamonds === 'number'
      ? cloudRes.diamonds
      : currentBalance + bonus;
  const nextTotal =
    cloudRes.synced && typeof cloudRes.totalEarned === 'number'
      ? cloudRes.totalEarned
      : Number(existingSum?.total_earned || 0) + bonus;
  const nextCount =
    cloudRes.synced && typeof cloudRes.downloadsRewarded === 'number'
      ? cloudRes.downloadsRewarded
      : Number(existingSum?.downloads_rewarded || 0) + 1;

  const now = new Date().toISOString();
  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      `INSERT OR REPLACE INTO diamond_claims (id, user_id, app_id, app_title, version, amount, claimed_at)
       VALUES (?,?,?,?,?,?,?)`,
      [
        claimId,
        user.uid,
        'offer_reward',
        sanitizeString(offer.title, FIELD_LIMITS.titleMax),
        'offer',
        bonus,
        now,
      ]
    );
    if (existingSum) {
      db.run(
        `UPDATE reward_summaries SET
          diamonds = ?,
          total_earned = ?,
          downloads_rewarded = ?,
          last_claim_id = ?,
          updated_at = ?
        WHERE user_id = ?`,
        [nextBalance, nextTotal, nextCount, claimId, now, user.uid]
      );
    } else {
      db.run(
        `INSERT INTO reward_summaries (
          user_id, diamonds, total_earned, downloads_rewarded, last_claim_id, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?)`,
        [user.uid, nextBalance, nextTotal, nextCount, claimId, now, now]
      );
    }
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    console.warn('Offer reward skipped:', err);
    return { awarded: false, diamonds: currentBalance, claimId };
  }
  await persistSqliteDb();
  return {
    awarded: true,
    diamonds: nextBalance,
    claimId,
    claim: {
      id: claimId,
      userId: user.uid,
      appId: 'offer_reward',
      appTitle: offer.title,
      version: 'offer',
      amount: bonus,
      claimedAt: now,
    },
  };
}

// ---------------------------------------------------------
// Coming Soon Pre-Registrations (Cloud + SQLite)
// ---------------------------------------------------------
export async function fetchUserPreRegistrations(
  uid: string | null
): Promise<PreRegistration[]> {
  if (!uid) return [];
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM pre_registrations WHERE user_id = ? ORDER BY created_at DESC',
    [uid]
  );
  const byApp = new Map<string, PreRegistration>();
  for (const r of rows) {
    const appId = String(r.app_id || '');
    if (!appId) continue;
    byApp.set(appId, {
      appId,
      appTitle: String(r.app_title || appId),
      packageName: String(r.package_name || ''),
      userId: String(r.user_id || uid),
      createdAt: String(r.created_at || ''),
      autoTriggeredAt: String(r.auto_triggered_at || '') || undefined,
      notified: Number(r.notified || 0) === 1,
    });
  }

  const cloudList = await fetchCloudPreRegistrations(uid);
  if (cloudList && cloudList.length > 0) {
    let changed = false;
    for (const item of cloudList) {
      byApp.set(item.appId, item);
      db.run(
        `INSERT OR REPLACE INTO pre_registrations (
          user_id, app_id, app_title, package_name, created_at, auto_triggered_at, notified
        ) VALUES (?,?,?,?,?,?,?)`,
        [
          uid,
          item.appId,
          sanitizeString(item.appTitle || item.appId, FIELD_LIMITS.titleMax),
          sanitizeString(item.packageName || '', FIELD_LIMITS.packageNameMax),
          String(item.createdAt || new Date().toISOString()),
          String(item.autoTriggeredAt || ''),
          item.notified ? 1 : 0,
        ]
      );
      changed = true;
    }
    if (changed) await persistSqliteDb();
  }
  return Array.from(byApp.values());
}

export async function setAppPreRegistered(
  app: StoreApp,
  user: StoreUser | null,
  register: boolean
): Promise<{ registered: boolean; requiresAuth?: boolean; record?: PreRegistration }> {
  if (!user) {
    return { registered: false, requiresAuth: true };
  }
  const db = await getSqliteDb();
  if (!register) {
    db.run('DELETE FROM pre_registrations WHERE user_id = ? AND app_id = ?', [user.uid, app.id]);
    await persistSqliteDb();
    deleteCloudPreRegistration(user.uid, app.id).catch(() => {});
    return { registered: false };
  }

  const now = new Date().toISOString();
  const record: PreRegistration = {
    appId: app.id,
    appTitle: sanitizeString(app.title || app.id, FIELD_LIMITS.titleMax),
    packageName: sanitizeString(app.packageName || '', FIELD_LIMITS.packageNameMax),
    userId: user.uid,
    createdAt: now,
    autoTriggeredAt: '',
    notified: false,
  };
  db.run(
    `INSERT OR REPLACE INTO pre_registrations (
      user_id, app_id, app_title, package_name, created_at, auto_triggered_at, notified
    ) VALUES (?,?,?,?,?,?,?)`,
    [
      user.uid,
      record.appId,
      record.appTitle,
      record.packageName,
      now,
      '',
      0,
    ]
  );
  await persistSqliteDb();
  syncCloudPreRegistration(user.uid, record).catch(() => {});
  return { registered: true, record };
}

export async function markPreRegistrationTriggered(
  uid: string,
  appId: string
): Promise<void> {
  if (!uid || !appId) return;
  const db = await getSqliteDb();
  const existing = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT * FROM pre_registrations WHERE user_id = ? AND app_id = ?',
    [uid, appId]
  );
  if (!existing) return;
  const now = new Date().toISOString();
  db.run(
    'UPDATE pre_registrations SET auto_triggered_at = ?, notified = 1 WHERE user_id = ? AND app_id = ?',
    [now, uid, appId]
  );
  await persistSqliteDb();
  syncCloudPreRegistration(uid, {
    appId,
    appTitle: String(existing.app_title || appId),
    packageName: String(existing.package_name || ''),
    userId: uid,
    createdAt: String(existing.created_at || now),
    autoTriggeredAt: now,
    notified: true,
  }).catch(() => {});
}

export async function toggleBookmark(
  app: StoreApp,
  user: StoreUser,
  currentlySaved: boolean
): Promise<void> {
  if (app.isSamplePreview) return;
  const db = await getSqliteDb();
  if (currentlySaved) {
    db.run('DELETE FROM user_bookmarks WHERE user_id = ? AND app_id = ?', [user.uid, app.id]);
  } else {
    db.run(
      `INSERT OR REPLACE INTO user_bookmarks (user_id, app_id, app_title, category, version, created_at)
       VALUES (?,?,?,?,?,?)`,
      [
        user.uid,
        app.id,
        sanitizeString(app.title, FIELD_LIMITS.titleMax),
        app.category,
        sanitizeString(app.currentVersion, FIELD_LIMITS.versionMax),
        new Date().toISOString(),
      ]
    );
  }
  await persistSqliteDb();
  syncCloudBookmark(app, user.uid, currentlySaved).catch(() => {});
}

// ---------------------------------------------------------
// Team & Roles
// ---------------------------------------------------------
export async function fetchAdmins(): Promise<AdminRecord[]> {
  const cloudAdmins = await fetchCloudAdmins();
  if (cloudAdmins !== null) return cloudAdmins;
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(db, 'SELECT * FROM admins ORDER BY created_at DESC');
  return rows.map((r) => ({
    uid: String(r.uid || ''),
    email: String(r.email || ''),
    role: r.role === 'admin' ? 'admin' : r.role === 'developer' ? 'developer' : 'moderator',
    addedBy: String(r.added_by || ''),
    createdAt: String(r.created_at || ''),
  }));
}

export async function fetchAdminEmails(): Promise<AdminEmailRecord[]> {
  const cloudList = await fetchCloudAdminEmails();
  if (cloudList !== null) return cloudList;
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM staff_emails ORDER BY created_at DESC'
  );
  return rows.map((r) => ({
    email: String(r.email || ''),
    role: r.role === 'admin' ? 'admin' : r.role === 'developer' ? 'developer' : 'moderator',
    addedBy: String(r.added_by || ''),
    addedByEmail: String(r.added_by_email || ''),
    createdAt: String(r.created_at || ''),
  }));
}

export async function addAdminEmailRecord(
  email: string,
  role: StaffRole,
  currentUser: StoreUser
): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!FIELD_PATTERNS.emailId.test(cleanEmail) || cleanEmail.length > FIELD_LIMITS.emailMax) {
    throw new Error('Enter a valid email address.');
  }
  if (isBootstrapOwnerEmail(cleanEmail)) {
    throw new Error('That email is already a protected Supreme Owner.');
  }
  const cloudRole: StaffRole = role === 'admin' ? 'admin' : role === 'developer' ? 'developer' : 'moderator';
  await syncCloudStaffEmail(cleanEmail, cloudRole, currentUser.email);
  const db = await getSqliteDb();
  db.run(
    `INSERT OR REPLACE INTO staff_emails (email, role, added_by, added_by_email, created_at)
     VALUES (?,?,?,?,?)`,
    [
      cleanEmail,
      cloudRole,
      currentUser.uid,
      (currentUser.email || '').slice(0, FIELD_LIMITS.emailMax),
      new Date().toISOString(),
    ]
  );
  await persistSqliteDb();
}

export async function updateAdminEmailRole(email: string, role: StaffRole): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (isBootstrapOwnerEmail(cleanEmail) && role !== 'admin') {
    throw new Error('Supreme Owner accounts cannot be downgraded.');
  }
  const cloudRole: StaffRole = role === 'admin' ? 'admin' : role === 'developer' ? 'developer' : 'moderator';
  await syncCloudStaffEmail(cleanEmail, cloudRole, getCloudAuthEmail());
  const db = await getSqliteDb();
  db.run('UPDATE staff_emails SET role = ? WHERE email = ?', [cloudRole, cleanEmail]);
  await persistSqliteDb();
}

export async function removeAdminEmailRecord(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (isBootstrapOwnerEmail(cleanEmail)) {
    throw new Error('Protected Supreme Owner accounts cannot be removed.');
  }
  await deleteCloudAdminEmail(cleanEmail);
  const db = await getSqliteDb();
  db.run('DELETE FROM staff_emails WHERE email = ?', [cleanEmail]);
  await persistSqliteDb();
}

export async function purgeOtherAdminsEverywhere(): Promise<{
  deletedEmails: number;
  deletedUids: number;
}> {
  let deletedEmails = 0;
  let deletedUids = 0;

  if (hasCloudAuthSession() && isOnlineWithDb()) {
    const cloudRes = await purgeNonOwnerAdminsInCloud();
    deletedEmails += cloudRes.deletedEmails;
    deletedUids += cloudRes.deletedUids;
  }

  const db = await getSqliteDb();
  const changed = syncOwnerSqliteRecords(db);
  if (changed) {
    await persistSqliteDb();
  }

  return { deletedEmails, deletedUids };
}

export async function addAdminRecord(
  uid: string,
  email: string,
  role: StaffRole,
  currentUser: StoreUser
): Promise<void> {
  const cleanUid = uid.trim();
  const cleanEmail = email.trim().toLowerCase();
  if (!FIELD_PATTERNS.id.test(cleanUid)) {
    throw new Error('UID must contain only letters, numbers, hyphens, or underscores.');
  }
  if (!cleanEmail.includes('@') || cleanEmail.length > FIELD_LIMITS.emailMax) {
    throw new Error('Enter a valid email address.');
  }
  const normalizedRole: StaffRole =
    role === 'admin' ? 'admin' : role === 'developer' ? 'developer' : 'moderator';
  if (hasCloudAuthSession() && isOnlineWithDb()) {
    await syncCloudAdminUid(cleanUid, cleanEmail, normalizedRole);
  }
  const db = await getSqliteDb();
  db.run(
    'INSERT OR REPLACE INTO admins (uid, email, role, added_by, created_at) VALUES (?,?,?,?,?)',
    [cleanUid, cleanEmail, normalizedRole, currentUser.uid, new Date().toISOString()]
  );
  await persistSqliteDb();
}

export async function updateAdminRole(uid: string, role: StaffRole): Promise<void> {
  const normalizedRole: StaffRole =
    role === 'admin' ? 'admin' : role === 'developer' ? 'developer' : 'moderator';
  const db = await getSqliteDb();
  if (hasCloudAuthSession() && isOnlineWithDb()) {
    const existingRow = queryOne<Record<string, SqlValue>>(
      db,
      'SELECT email FROM admins WHERE uid = ?',
      [uid]
    );
    const cloudList = existingRow ? null : await fetchCloudAdmins();
    const matchedCloud = cloudList?.find((a) => a.uid === uid);
    const existingEmail = String(existingRow?.email || matchedCloud?.email || '');
    await syncCloudAdminUid(uid, existingEmail, normalizedRole);
  }
  db.run('UPDATE admins SET role = ? WHERE uid = ?', [normalizedRole, uid]);
  await persistSqliteDb();
}

export async function removeAdminRecord(uid: string): Promise<void> {
  if (hasCloudAuthSession() && isOnlineWithDb()) {
    await deleteCloudAdminUid(uid);
  }
  const db = await getSqliteDb();
  db.run('DELETE FROM admins WHERE uid = ?', [uid]);
  await persistSqliteDb();
}

export async function rebuildStoreDatabases(options: {
  mode: 'schema_and_local' | 'wipe_all';
}): Promise<{ deletedApps: number; deletedReports: number; stats: DatabaseStats }> {
  let deletedApps = 0;
  let deletedReports = 0;

  if (hasCloudAuthSession() && isOnlineWithDb()) {
    const cloudRes = await destroyAndRebuildCloudDatabase({
      purgeCatalog: options.mode === 'wipe_all',
    });
    deletedApps = cloudRes.deletedApps;
    deletedReports = cloudRes.deletedReports;
  }

  clearStorefrontCache();
  const stats = await destroyAndRebuildSqliteDatabase();

  return { deletedApps, deletedReports, stats };
}
