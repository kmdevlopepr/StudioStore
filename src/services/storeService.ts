import type { SqlValue } from 'sql.js';
import {
  getSqliteDb,
  hashPassword,
  persistSqliteDb,
  queryOne,
  queryRows,
  readStoreConfigRow,
  safeJsonParse,
  verifyPassword,
} from '../db/sqliteEngine.ts';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_STORE_CONFIG,
  DIAMONDS_DAILY_BONUS,
  DIAMONDS_PER_DOWNLOAD,
  FIELD_LIMITS,
  FIELD_PATTERNS,
  LISTING_CATEGORY_IDS,
  type AdminEmailRecord,
  type AdminRecord,
  type AppCategory,
  type AppFormInput,
  type AppReport,
  type AppReview,
  type AppStatus,
  type CountryRuleMode,
  type DeveloperProfile,
  type DeveloperStatus,
  type DiamondClaim,
  type DiamondRankEntry,
  type DiamondSummary,
  type ListingCategoryId,
  type OfferBadgeKind,
  type OfferItemKind,
  type Platform,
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
} from '../types.ts';
import { SHOWCASE_APPS, SHOWCASE_RELEASES } from '../data/showcaseCatalog.ts';
import { DEFAULT_OFFER_BANNER } from '../data/showcaseOffers.ts';
import { compareVersions } from '../utils/deviceUpdates.ts';
import {
  awardGuestDailyDiamonds,
  awardGuestDiamonds,
  buildDailyClaimId,
  buildDiamondClaimId,
  getDiamondTier,
  getTodayDateKey,
  spendGuestDiamonds,
} from '../utils/diamonds.ts';
import { normalizeCountriesList } from '../utils/countryAvailability.ts';
import { signInWithGoogle, signOutUser } from '../firebase.ts';
import {
  deleteCloudApp,
  deleteCloudReview,
  fetchCloudBookmarks,
  fetchCloudPublishedApps,
  fetchCloudReleases,
  fetchCloudReviews,
  fetchCloudStaffApps,
  fetchCloudStoreConfig,
  incrementCloudDownloadCount,
  saveCloudStoreConfig,
  syncCloudBookmark,
  updateCloudAppStatus,
  upsertCloudApp,
  upsertCloudRelease,
  upsertCloudReview,
} from './firestoreSync.ts';

const SESSION_STORAGE_KEY = 'studiostore-session-v1';
const SESSION_PROVIDER_KEY = 'studiostore-session-provider-v1';

export type SessionProvider = 'local' | 'google';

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
    const rewardDiamonds = Math.max(0, Math.min(5000, Math.floor(Number(rec.rewardDiamonds || 0))));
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
    row.release_availability === 'not_published' ? 'not_published' : 'available';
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
  return {
    uid: String(row.uid || ''),
    email: String(row.email || ''),
    displayName: String(row.display_name || 'Store Member'),
    photoURL: String(row.photo_url || ''),
    emailVerified: true,
    isOwner: Number(row.is_owner) === 1,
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
    return val === 'google' || val === 'local' ? val : null;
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
  const existing = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT uid FROM users WHERE email = ?',
    [cleanEmail]
  );
  if (existing) {
    throw new Error('An account with that email already exists. Switch to Sign in.');
  }

  const ownerExists = await getHasOwnerAccount();
  // First account created on a fresh independent copy becomes the store owner.
  // Once a store.sqlite containing an owner account is committed to GitHub, visitors register as regular members.
  const assignOwner = !ownerExists;

  const { saltHex, hashHex } = await hashPassword(password);
  const uid = generateUserId();
  const now = new Date().toISOString();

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
    emailVerified: true,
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
  const db = await getSqliteDb();
  const row = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT uid, email, display_name, photo_url, password_salt, password_hash, is_owner FROM users WHERE email = ?',
    [cleanEmail]
  );
  if (!row) {
    throw new Error('No account found for that email. Create an account first.');
  }
  const salt = String(row.password_salt || '');
  const hash = String(row.password_hash || '');
  if (salt === 'google' || !hash) {
    throw new Error('This account uses Google Sign-In. Click "Continue with Google" above.');
  }
  const ok = await verifyPassword(password, salt, hash);
  if (!ok) {
    throw new Error('Incorrect password. Please try again.');
  }
  const user = rowToStoreUser(row);
  writeSessionUid(user.uid, 'local');
  return user;
}

export async function syncGoogleUserToSqlite(fbUser: {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified?: boolean;
}): Promise<StoreUser> {
  const db = await getSqliteDb();
  const cleanEmail = (fbUser.email || '').trim().toLowerCase().slice(0, FIELD_LIMITS.emailMax);
  const fallbackName = cleanEmail ? cleanEmail.split('@')[0] : 'Google User';
  const cleanName =
    sanitizeString(fbUser.displayName || fallbackName, FIELD_LIMITS.displayNameMax) || 'Google User';
  const cleanPhoto = sanitizeString(fbUser.photoURL || '', FIELD_LIMITS.urlMax);
  const isBootstrapOwner =
    cleanEmail !== '' && cleanEmail === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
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
    const nextOwner = Number(existing.is_owner) === 1 || isBootstrapOwner;
    const nextName = cleanName || String(existing.display_name || 'Google User');
    const nextPhoto = cleanPhoto || String(existing.photo_url || '');
    const changed =
      String(existing.display_name || '') !== nextName ||
      String(existing.photo_url || '') !== nextPhoto ||
      (Number(existing.is_owner) === 1) !== nextOwner;

    if (changed) {
      db.run(
        'UPDATE users SET display_name = ?, photo_url = ?, is_owner = ?, updated_at = ? WHERE uid = ?',
        [nextName, nextPhoto, nextOwner ? 1 : 0, now, existingUid]
      );
      await persistSqliteDb();
    }

    writeSessionUid(existingUid, 'google');
    return {
      uid: existingUid,
      email: String(existing.email || cleanEmail),
      displayName: nextName,
      photoURL: nextPhoto,
      emailVerified: fbUser.emailVerified !== false,
      isOwner: nextOwner,
    };
  }

  const ownerExists = await getHasOwnerAccount();
  const assignOwner = !ownerExists || isBootstrapOwner;

  db.run(
    `INSERT INTO users (
      uid, email, display_name, photo_url, password_salt, password_hash, is_owner, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?)`,
    [fbUser.uid, cleanEmail, cleanName, cleanPhoto, 'google', '', assignOwner ? 1 : 0, now, now]
  );
  await persistSqliteDb();

  writeSessionUid(fbUser.uid, 'google');
  return {
    uid: fbUser.uid,
    email: cleanEmail,
    displayName: cleanName,
    photoURL: cleanPhoto,
    emailVerified: fbUser.emailVerified !== false,
    isOwner: assignOwner,
  };
}

export async function signInWithGoogleAccount(options?: {
  useNativeSha1?: boolean;
}): Promise<StoreUser> {
  const fbUser = await signInWithGoogle(options);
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
  if (!FIELD_PATTERNS.httpOrEmpty.test(input.downloadUrl.trim())) {
    return 'Download URL must start with https:// or http:// (or stay empty for metadata-only draft).';
  }
  if (!FIELD_PATTERNS.githubOrEmpty.test(input.githubRepoUrl.trim())) {
    return 'GitHub Repo URL must start with https://github.com/ (or stay empty).';
  }
  const coverTrimmed = input.coverUrl.trim();
  if (!isAllowedImageUrl(coverTrimmed, true)) {
    return 'App icon must be a valid https:// URL, built-in preset, or uploaded PNG/JPEG/WebP image (under 100 KB).';
  }
  const bgTrimmed = (input.featuredBgUrl || '').trim();
  if (!isAllowedImageUrl(bgTrimmed, true)) {
    return 'Featured background must be a valid https:// URL or uploaded PNG/JPEG/WebP image (under 100 KB).';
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
  if (user.isOwner || emailLower === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    return { isStaff: true, isFullAdmin: true, isOwner: true, isDeveloper: true, role: 'owner' };
  }

  const db = await getSqliteDb();
  let matchedRole: StaffRole | null = null;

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

  // Also check if user has an approved developer profile
  const devRow = queryOne<Record<string, SqlValue>>(
    db,
    "SELECT status FROM developer_profiles WHERE uid = ? AND status = 'approved'",
    [user.uid]
  );
  const isApprovedDev = Boolean(devRow);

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
  // SQLite reads directly from memory — kept as a no-op for caller compatibility.
}

export function readCachedPublicApps(): StoreApp[] {
  return [];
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
    return {
      ...localConfig,
      announcementEnabled:
        typeof cloudConfig.announcementEnabled === 'boolean'
          ? cloudConfig.announcementEnabled
          : localConfig.announcementEnabled,
      announcementText:
        typeof cloudConfig.announcementText === 'string'
          ? cloudConfig.announcementText
          : localConfig.announcementText,
      featuredIds:
        cloudConfig.featuredIds && cloudConfig.featuredIds.length > 0
          ? cloudConfig.featuredIds
          : localConfig.featuredIds,
      sectionOrder:
        cloudConfig.sectionOrder && cloudConfig.sectionOrder.length > 0
          ? cloudConfig.sectionOrder
          : localConfig.sectionOrder,
      categories:
        cloudConfig.categories && cloudConfig.categories.length > 0
          ? cloudConfig.categories
          : localConfig.categories,
      defaultTags:
        cloudConfig.defaultTags && cloudConfig.defaultTags.length > 0
          ? cloudConfig.defaultTags
          : localConfig.defaultTags,
      trendingItems: cloudConfig.trendingItems ?? localConfig.trendingItems,
    };
  } catch (err) {
    console.warn('Could not read store config from SQLite:', err);
    return { ...DEFAULT_STORE_CONFIG };
  }
}

export async function saveStoreConfig(config: StoreConfig): Promise<void> {
  const db = await getSqliteDb();
  const now = new Date().toISOString();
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
      JSON.stringify(config.featuredIds.slice(0, FIELD_LIMITS.featuredIdsMax)),
      JSON.stringify(config.sectionOrder.slice(0, FIELD_LIMITS.sectionOrderMax)),
      JSON.stringify(config.categories.slice(0, FIELD_LIMITS.categoriesMax)),
      JSON.stringify(sanitizeTags(config.defaultTags).slice(0, FIELD_LIMITS.defaultTagsMax)),
      JSON.stringify(sanitizeTrendingItems(config.trendingItems)),
      JSON.stringify(sanitizeStoreOffers(config.offers)),
      config.hideDefaultCatalog ? 1 : 0,
      JSON.stringify(Array.isArray(config.hiddenDefaultAppIds) ? config.hiddenDefaultAppIds : []),
      now,
    ]
  );
  await persistSqliteDb();
  saveCloudStoreConfig(config).catch((err) => {
    console.warn('Cloud storeConfig save deferred:', err);
  });
}

// ---------------------------------------------------------
// Apps & Releases
// ---------------------------------------------------------
export async function fetchStoreApps(
  includeDrafts: boolean,
  _forceRefresh = false
): Promise<StoreApp[]> {
  const db = await getSqliteDb();
  const rows = includeDrafts
    ? queryRows<Record<string, SqlValue>>(db, 'SELECT * FROM apps ORDER BY updated_at DESC')
    : queryRows<Record<string, SqlValue>>(
        db,
        "SELECT * FROM apps WHERE status = 'published' ORDER BY updated_at DESC"
      );
  const localApps = rows.map(rowToStoreApp);

  // Pull live catalog from Firestore when online and merge with local SQLite cache
  const cloudApps = includeDrafts
    ? (await fetchCloudStaffApps()) ?? (await fetchCloudPublishedApps())
    : await fetchCloudPublishedApps();

  if (!cloudApps || cloudApps.length === 0) {
    return localApps;
  }

  const byId = new Map<string, StoreApp>();
  for (const app of localApps) byId.set(app.id, app);
  for (const app of cloudApps) {
    const existing = byId.get(app.id);
    // Preserve local diamondPrice while letting cloud win on live catalog fields
    byId.set(app.id, {
      ...app,
      diamondPrice: existing?.diamondPrice ?? app.diamondPrice ?? 0,
    });
  }

  return Array.from(byId.values()).sort((a, b) =>
    String(b.updatedAt || b.releaseDate || '').localeCompare(String(a.updatedAt || a.releaseDate || ''))
  );
}

export async function fetchDeveloperApps(uid: string): Promise<StoreApp[]> {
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
  const safeStatus: AppStatus = isStaffWrite
    ? input.status
    : input.status === 'pending_review'
    ? 'pending_review'
    : 'draft';
  const listingCategory = (LISTING_CATEGORY_IDS as readonly string[]).includes(input.listingCategory)
    ? input.listingCategory
    : input.category;
  const releaseAvailability: ReleaseAvailability =
    input.releaseAvailability === 'not_published' ? 'not_published' : 'available';
  const countryMode: CountryRuleMode =
    input.countryMode === 'allow' || input.countryMode === 'deny' ? input.countryMode : 'all';
  const countries = countryMode === 'all' ? [] : normalizeCountriesList(input.countries);

  const db = await getSqliteDb();

  if (isEditing) {
    const existing = queryOne<Record<string, SqlValue>>(
      db,
      'SELECT featured, featured_gradient, featured_order FROM apps WHERE id = ?',
      [id]
    );
    if (!existing) {
      throw new Error(`App "${id}" was not found in the database.`);
    }
    const featured = isStaffWrite ? (input.featured ? 1 : 0) : Number(existing.featured || 0);
    const featuredGradient = isStaffWrite
      ? sanitizeString(input.featuredGradient || '', FIELD_LIMITS.featuredGradientMax)
      : String(existing.featured_gradient || '');
    const featuredOrder = isStaffWrite
      ? Math.max(0, Math.min(999, Math.floor(input.featuredOrder || 0)))
      : Number(existing.featured_order || 0);

    const safeDiamondPrice = Math.max(0, Math.min(10000, Math.floor(Number(input.diamondPrice || 0))));

    db.run(
      `UPDATE apps SET
        title = ?, tagline = ?, description = ?, category = ?, listing_category = ?,
        release_availability = ?, country_mode = ?, countries_json = ?,
        author_name = ?, current_version = ?, release_date = ?, file_name = ?,
        file_size = ?, file_size_bytes = ?, license = ?, platforms_json = ?,
        download_url = ?, github_repo_url = ?, cover_url = ?, cover_preset = ?,
        featured_bg_url = ?, featured_gradient = ?, featured_order = ?, sha256 = ?,
        featured = ?, status = ?, changelog = ?, package_name = ?, min_android = ?,
        apk_arch = ?, age_rating_system = ?, age_rating_value = ?,
        screenshots_json = ?, tags_json = ?, diamond_price = ?, updated_at = ?
      WHERE id = ?`,
      [
        sanitizeString(input.title, FIELD_LIMITS.titleMax),
        sanitizeString(input.tagline, FIELD_LIMITS.taglineMax),
        sanitizeString(input.description, FIELD_LIMITS.descriptionMax),
        input.category,
        listingCategory,
        releaseAvailability,
        countryMode,
        JSON.stringify(countries),
        sanitizeString(input.authorName, FIELD_LIMITS.authorNameMax),
        sanitizeString(input.currentVersion, FIELD_LIMITS.versionMax),
        input.releaseDate.trim(),
        sanitizeString(input.fileName, FIELD_LIMITS.fileNameMax),
        sanitizeString(input.fileSize, FIELD_LIMITS.fileSizeMax),
        Math.max(0, Math.floor(input.fileSizeBytes || 0)),
        sanitizeString(input.license, FIELD_LIMITS.licenseMax),
        JSON.stringify(input.platforms.slice(0, 6)),
        sanitizeString(input.downloadUrl, FIELD_LIMITS.urlMax),
        sanitizeString(input.githubRepoUrl, FIELD_LIMITS.urlMax),
        sanitizeString(input.coverUrl, FIELD_LIMITS.coverDataUrlMax),
        sanitizeString(input.coverPreset || 'minimal-slate', 64),
        sanitizeString(input.featuredBgUrl || '', FIELD_LIMITS.coverDataUrlMax),
        featuredGradient,
        featuredOrder,
        sanitizeString(input.sha256, FIELD_LIMITS.sha256Max),
        featured,
        safeStatus,
        sanitizeString(input.changelog, FIELD_LIMITS.changelogMax),
        sanitizeString(input.packageName, FIELD_LIMITS.packageNameMax),
        sanitizeString(input.minAndroid || 'Android 8.0+', FIELD_LIMITS.minAndroidMax),
        sanitizeString(input.apkArch || 'universal', FIELD_LIMITS.apkArchMax),
        sanitizeString(input.ageRatingSystem || 'PEGI', FIELD_LIMITS.ageRatingSystemMax),
        sanitizeString(input.ageRatingValue || '3', FIELD_LIMITS.ageRatingValueMax),
        JSON.stringify(sanitizeScreenshots(input.screenshots || [])),
        JSON.stringify(sanitizeTags(input.tags || [])),
        safeDiamondPrice,
        now,
        id,
      ]
    );
  } else {
    const existing = queryOne<Record<string, SqlValue>>(
      db,
      'SELECT id FROM apps WHERE id = ?',
      [id]
    );
    if (existing) {
      throw new Error(
        `An app with Store ID "${id}" already exists. Choose a different Store ID or edit the existing app.`
      );
    }

    const safeDiamondPrice = Math.max(0, Math.min(10000, Math.floor(Number(input.diamondPrice || 0))));
    const releaseId = `v-${input.currentVersion.trim().replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 48) || 'initial'}`;
    db.run('BEGIN TRANSACTION');
    try {
      db.run(
        `INSERT INTO apps (
          id, title, tagline, description, category, listing_category,
          release_availability, country_mode, countries_json,
          author_name, owner_id, current_version, release_date,
          file_name, file_size, file_size_bytes, license, platforms_json,
          download_url, github_repo_url, cover_url, cover_preset,
          featured_bg_url, featured_gradient, featured_order, sha256,
          featured, status, download_count, changelog, package_name,
          min_android, apk_arch, age_rating_system, age_rating_value,
          screenshots_json, tags_json, review_note, diamond_price, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          id,
          sanitizeString(input.title, FIELD_LIMITS.titleMax),
          sanitizeString(input.tagline, FIELD_LIMITS.taglineMax),
          sanitizeString(input.description, FIELD_LIMITS.descriptionMax),
          input.category,
          listingCategory,
          releaseAvailability,
          countryMode,
          JSON.stringify(countries),
          sanitizeString(input.authorName, FIELD_LIMITS.authorNameMax),
          user.uid,
          sanitizeString(input.currentVersion, FIELD_LIMITS.versionMax),
          input.releaseDate.trim(),
          sanitizeString(input.fileName, FIELD_LIMITS.fileNameMax),
          sanitizeString(input.fileSize, FIELD_LIMITS.fileSizeMax),
          Math.max(0, Math.floor(input.fileSizeBytes || 0)),
          sanitizeString(input.license, FIELD_LIMITS.licenseMax),
          JSON.stringify(input.platforms.slice(0, 6)),
          sanitizeString(input.downloadUrl, FIELD_LIMITS.urlMax),
          sanitizeString(input.githubRepoUrl, FIELD_LIMITS.urlMax),
          sanitizeString(input.coverUrl, FIELD_LIMITS.coverDataUrlMax),
          sanitizeString(input.coverPreset || 'minimal-slate', 64),
          sanitizeString(input.featuredBgUrl || '', FIELD_LIMITS.coverDataUrlMax),
          isStaffWrite ? sanitizeString(input.featuredGradient || '', FIELD_LIMITS.featuredGradientMax) : '',
          isStaffWrite ? Math.max(0, Math.min(999, Math.floor(input.featuredOrder || 0))) : 0,
          sanitizeString(input.sha256, FIELD_LIMITS.sha256Max),
          isStaffWrite && input.featured ? 1 : 0,
          safeStatus,
          0,
          sanitizeString(input.changelog, FIELD_LIMITS.changelogMax),
          sanitizeString(input.packageName, FIELD_LIMITS.packageNameMax),
          sanitizeString(input.minAndroid || 'Android 8.0+', FIELD_LIMITS.minAndroidMax),
          sanitizeString(input.apkArch || 'universal', FIELD_LIMITS.apkArchMax),
          sanitizeString(input.ageRatingSystem || 'PEGI', FIELD_LIMITS.ageRatingSystemMax),
          sanitizeString(input.ageRatingValue || '3', FIELD_LIMITS.ageRatingValueMax),
          JSON.stringify(sanitizeScreenshots(input.screenshots || [])),
          JSON.stringify(sanitizeTags(input.tags || [])),
          '',
          safeDiamondPrice,
          now,
          now,
        ]
      );
      db.run(
        `INSERT INTO releases (
          id, app_id, version, release_date, notes, file_name,
          file_size, download_url, sha256, owner_id, created_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [
          releaseId,
          id,
          sanitizeString(input.currentVersion, FIELD_LIMITS.versionMax),
          input.releaseDate.trim(),
          sanitizeString(input.changelog || 'Initial release.', FIELD_LIMITS.changelogMax),
          sanitizeString(input.fileName, FIELD_LIMITS.fileNameMax),
          sanitizeString(input.fileSize, FIELD_LIMITS.fileSizeMax),
          sanitizeString(input.downloadUrl, FIELD_LIMITS.urlMax),
          sanitizeString(input.sha256, FIELD_LIMITS.sha256Max),
          user.uid,
          now,
        ]
      );
      db.run('COMMIT');
    } catch (err) {
      db.run('ROLLBACK');
      throw err;
    }
  }
  await persistSqliteDb();
  const savedRow = queryOne<Record<string, SqlValue>>(db, 'SELECT * FROM apps WHERE id = ?', [id]);
  if (savedRow) {
    const savedApp = rowToStoreApp(savedRow);
    upsertCloudApp(savedApp, !isEditing).catch((err) => {
      console.warn('Cloud app sync deferred:', err);
    });
    if (!isEditing) {
      const releaseId = `v-${input.currentVersion.trim().replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 48) || 'initial'}`;
      upsertCloudRelease({
        id: releaseId,
        appId: id,
        version: sanitizeString(input.currentVersion, FIELD_LIMITS.versionMax),
        releaseDate: input.releaseDate.trim(),
        notes: sanitizeString(input.changelog || 'Initial release.', FIELD_LIMITS.changelogMax),
        fileName: sanitizeString(input.fileName, FIELD_LIMITS.fileNameMax),
        fileSize: sanitizeString(input.fileSize, FIELD_LIMITS.fileSizeMax),
        downloadUrl: sanitizeString(input.downloadUrl, FIELD_LIMITS.urlMax),
        sha256: sanitizeString(input.sha256, FIELD_LIMITS.sha256Max),
        ownerId: user.uid,
        createdAt: now,
      }).catch(() => {});
    }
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
  user: StoreUser
): Promise<void> {
  if (!FIELD_PATTERNS.version.test(release.version.trim())) {
    throw new Error('Version must look like 1.2.0 or 2.0.0-rc1.');
  }
  if (!FIELD_PATTERNS.date.test(release.releaseDate.trim())) {
    throw new Error('Date must use YYYY-MM-DD format.');
  }
  if (!FIELD_PATTERNS.httpOrEmpty.test(release.downloadUrl.trim())) {
    throw new Error('Download URL must start with https:// or http:// (or stay empty).');
  }
  if (!FIELD_PATTERNS.sha256.test(release.sha256.trim())) {
    throw new Error('SHA-256 must be 64 hex characters (or stay empty).');
  }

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

  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      `INSERT INTO releases (
        id, app_id, version, release_date, notes, file_name,
        file_size, download_url, sha256, owner_id, created_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [
        releaseId,
        app.id,
        sanitizeString(release.version, FIELD_LIMITS.versionMax),
        release.releaseDate.trim(),
        sanitizeString(release.notes, FIELD_LIMITS.changelogMax),
        sanitizeString(release.fileName, FIELD_LIMITS.fileNameMax),
        sanitizeString(release.fileSize, FIELD_LIMITS.fileSizeMax),
        sanitizeString(release.downloadUrl, FIELD_LIMITS.urlMax),
        sanitizeString(release.sha256, FIELD_LIMITS.sha256Max),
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
        sanitizeString(release.version, FIELD_LIMITS.versionMax),
        release.releaseDate.trim(),
        sanitizeString(release.fileName, FIELD_LIMITS.fileNameMax),
        sanitizeString(release.fileSize, FIELD_LIMITS.fileSizeMax),
        Math.max(0, Math.floor(release.fileSizeBytes || 0)),
        sanitizeString(release.downloadUrl, FIELD_LIMITS.urlMax),
        sanitizeString(release.sha256, FIELD_LIMITS.sha256Max),
        sanitizeString(release.notes, FIELD_LIMITS.changelogMax),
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
  upsertCloudRelease({
    id: releaseId,
    appId: app.id,
    version: sanitizeString(release.version, FIELD_LIMITS.versionMax),
    releaseDate: release.releaseDate.trim(),
    notes: sanitizeString(release.notes, FIELD_LIMITS.changelogMax),
    fileName: sanitizeString(release.fileName, FIELD_LIMITS.fileNameMax),
    fileSize: sanitizeString(release.fileSize, FIELD_LIMITS.fileSizeMax),
    downloadUrl: sanitizeString(release.downloadUrl, FIELD_LIMITS.urlMax),
    sha256: sanitizeString(release.sha256, FIELD_LIMITS.sha256Max),
    ownerId: user.uid,
    createdAt: now,
  }).catch(() => {});
  const updatedRow = queryOne<Record<string, SqlValue>>(db, 'SELECT * FROM apps WHERE id = ?', [app.id]);
  if (updatedRow) {
    upsertCloudApp(rowToStoreApp(updatedRow), false).catch(() => {});
  }
}

export async function setAppStatus(
  appId: string,
  status: AppStatus,
  reviewNote?: string
): Promise<void> {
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
  updateCloudAppStatus(appId, status, reviewNote).catch(() => {});
}

export async function toggleAppStatus(app: StoreApp): Promise<void> {
  await setAppStatus(app.id, app.status === 'published' ? 'unpublished' : 'published');
}

export async function updateAppFeatured(
  appId: string,
  featured: boolean,
  featuredOrder: number,
  featuredGradient?: string
): Promise<void> {
  const db = await getSqliteDb();
  const now = new Date().toISOString();
  const orderVal = Math.max(0, Math.min(999, Math.floor(featuredOrder)));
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

export async function deleteStoreApp(appId: string): Promise<void> {
  const db = await getSqliteDb();
  db.run('BEGIN TRANSACTION');
  try {
    db.run('DELETE FROM releases WHERE app_id = ?', [appId]);
    db.run('DELETE FROM reviews WHERE app_id = ?', [appId]);
    db.run('DELETE FROM apps WHERE id = ?', [appId]);
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
  await persistSqliteDb();
  deleteCloudApp(appId).catch(() => {});
}

export async function deleteDraftApps(): Promise<number> {
  const db = await getSqliteDb();
  const drafts = queryRows<Record<string, SqlValue>>(
    db,
    "SELECT id FROM apps WHERE status = 'draft' OR status = 'unpublished'"
  );
  if (drafts.length === 0) return 0;
  db.run('BEGIN TRANSACTION');
  try {
    for (const d of drafts) {
      const id = String(d.id);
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
  return drafts.length;
}

export async function deleteDefaultApps(config: StoreConfig): Promise<StoreConfig> {
  const db = await getSqliteDb();
  const defaultIds = SHOWCASE_APPS.map((a) => a.id);
  db.run('BEGIN TRANSACTION');
  try {
    for (const id of defaultIds) {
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
  const nextConfig: StoreConfig = {
    ...config,
    hideDefaultCatalog: true,
    hiddenDefaultAppIds: defaultIds,
  };
  await saveStoreConfig(nextConfig);
  return nextConfig;
}

export async function restoreDefaultApps(config: StoreConfig): Promise<StoreConfig> {
  const nextConfig: StoreConfig = {
    ...config,
    hideDefaultCatalog: false,
    hiddenDefaultAppIds: [],
  };
  await saveStoreConfig(nextConfig);
  return nextConfig;
}

export async function hideSingleDefaultApp(appId: string, config: StoreConfig): Promise<StoreConfig> {
  const existing = new Set(config.hiddenDefaultAppIds || []);
  existing.add(appId);
  const nextConfig: StoreConfig = {
    ...config,
    hiddenDefaultAppIds: Array.from(existing),
  };
  await saveStoreConfig(nextConfig);
  return nextConfig;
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
  comment: string
): Promise<void> {
  const clamped = Math.max(1, Math.min(5, Math.round(rating)));
  const cleanComment = sanitizeString(comment, FIELD_LIMITS.reviewCommentMax);
  const cleanName = sanitizeString(user.displayName || 'Store Member', FIELD_LIMITS.displayNameMax);
  const cleanPhoto = FIELD_PATTERNS.httpOrEmpty.test(user.photoURL || '')
    ? (user.photoURL || '').slice(0, FIELD_LIMITS.urlMax)
    : '';
  const now = new Date().toISOString();
  const db = await getSqliteDb();
  const existing = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT id FROM reviews WHERE app_id = ? AND user_id = ?',
    [appId, user.uid]
  );
  if (existing) {
    db.run(
      'UPDATE reviews SET rating = ?, comment = ?, user_name = ?, user_photo = ?, updated_at = ? WHERE app_id = ? AND user_id = ?',
      [clamped, cleanComment, cleanName, cleanPhoto, now, appId, user.uid]
    );
  } else {
    db.run(
      `INSERT INTO reviews (
        id, app_id, user_id, user_name, user_photo, rating, comment, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?)`,
      [user.uid, appId, user.uid, cleanName, cleanPhoto, clamped, cleanComment, now, now]
    );
  }
  await persistSqliteDb();
  upsertCloudReview(appId, clamped, cleanComment, cleanName, cleanPhoto).catch(() => {});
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
  const db = await getSqliteDb();
  const row = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT * FROM developer_profiles WHERE uid = ?',
    [uid]
  );
  return row ? rowToDevProfile(row) : null;
}

export async function fetchAllDeveloperProfiles(): Promise<DeveloperProfile[]> {
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM developer_profiles ORDER BY updated_at DESC LIMIT 100'
  );
  return rows.map(rowToDevProfile);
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

  const now = new Date().toISOString();
  const db = await getSqliteDb();
  const existing = await fetchMyDeveloperProfile(user.uid);
  if (!existing) {
    db.run(
      `INSERT INTO developer_profiles (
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
      `UPDATE developer_profiles SET
        display_name = ?, studio_name = ?, contact_email = ?, website = ?,
        bio = ?, status = ?, updated_at = ?
      WHERE uid = ?`,
      [
        sanitizeString(input.displayName || existing.displayName, FIELD_LIMITS.displayNameMax),
        sanitizeString(input.studioName, FIELD_LIMITS.studioNameMax),
        sanitizeString(input.contactEmail, FIELD_LIMITS.emailMax),
        sanitizeString(websiteTrimmed, FIELD_LIMITS.urlMax),
        sanitizeString(input.bio, FIELD_LIMITS.bioMax),
        nextStatus,
        now,
        user.uid,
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
  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      'UPDATE apps SET download_count = download_count + 1, updated_at = ? WHERE id = ?',
      [now, app.id]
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
  return true;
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
  const cloudBookmarks = await fetchCloudBookmarks(uid);
  const bmByAppId = new Map<string, UserBookmark>();
  for (const bm of localBookmarks) bmByAppId.set(bm.appId, bm);
  if (cloudBookmarks) {
    for (const bm of cloudBookmarks) bmByAppId.set(bm.appId, bm);
  }

  return {
    downloads: dlRows.map((r) => ({
      id: String(r.id || ''),
      appId: String(r.app_id || ''),
      appTitle: String(r.app_title || ''),
      version: String(r.version || ''),
      category: (r.category === 'tools' || r.category === 'games' ? r.category : 'apps') as AppCategory,
      userId: String(r.user_id || uid),
      downloadedAt: String(r.downloaded_at || ''),
    })),
    bookmarks: Array.from(bmByAppId.values()),
  };
}

export async function fetchUserDiamonds(uid: string): Promise<{
  summary: DiamondSummary | null;
  claims: DiamondClaim[];
}> {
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
  return {
    summary: sumRow
      ? {
          userId: String(sumRow.user_id || uid),
          diamonds: Number(sumRow.diamonds || 0),
          totalEarned: Number(sumRow.total_earned || 0),
          downloadsRewarded: Number(sumRow.downloads_rewarded || 0),
          lastClaimId: String(sumRow.last_claim_id || ''),
          createdAt: String(sumRow.created_at || ''),
          updatedAt: String(sumRow.updated_at || ''),
        }
      : null,
    claims: claimRows.map((r) => ({
      id: String(r.id || ''),
      userId: String(r.user_id || uid),
      appId: String(r.app_id || ''),
      appTitle: String(r.app_title || ''),
      version: String(r.version || ''),
      amount: Number(r.amount || 0),
      claimedAt: String(r.claimed_at || ''),
    })),
  };
}

export async function awardDownloadDiamonds(
  app: StoreApp,
  version: string,
  user: StoreUser
): Promise<{ awarded: boolean; diamonds: number; claimId: string }> {
  const claimId = buildDiamondClaimId(app.id, version);
  const db = await getSqliteDb();
  const existingSum = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT diamonds FROM reward_summaries WHERE user_id = ?',
    [user.uid]
  );
  const currentBalance = Number(existingSum?.diamonds || 0);
  const existingClaim = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT id FROM diamond_claims WHERE user_id = ? AND id = ?',
    [user.uid, claimId]
  );
  if (existingClaim) {
    return { awarded: false, diamonds: currentBalance, claimId };
  }

  const now = new Date().toISOString();
  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      `INSERT INTO diamond_claims (id, user_id, app_id, app_title, version, amount, claimed_at)
       VALUES (?,?,?,?,?,?,?)`,
      [
        claimId,
        user.uid,
        sanitizeString(app.id, FIELD_LIMITS.appIdMax),
        sanitizeString(app.title, FIELD_LIMITS.titleMax),
        sanitizeString(version, FIELD_LIMITS.versionMax),
        DIAMONDS_PER_DOWNLOAD,
        now,
      ]
    );
    if (existingSum) {
      db.run(
        `UPDATE reward_summaries SET
          diamonds = diamonds + ?,
          total_earned = total_earned + ?,
          downloads_rewarded = downloads_rewarded + 1,
          last_claim_id = ?,
          updated_at = ?
        WHERE user_id = ?`,
        [DIAMONDS_PER_DOWNLOAD, DIAMONDS_PER_DOWNLOAD, claimId, now, user.uid]
      );
    } else {
      db.run(
        `INSERT INTO reward_summaries (
          user_id, diamonds, total_earned, downloads_rewarded, last_claim_id, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?)`,
        [user.uid, DIAMONDS_PER_DOWNLOAD, DIAMONDS_PER_DOWNLOAD, 1, claimId, now, now]
      );
    }
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    console.warn('Diamond claim skipped:', err);
    return { awarded: false, diamonds: currentBalance, claimId };
  }
  await persistSqliteDb();
  return {
    awarded: true,
    diamonds: currentBalance + DIAMONDS_PER_DOWNLOAD,
    claimId,
  };
}

// ---------------------------------------------------------
// Daily +10 Diamonds, Special Diamond Apps & Ranking Leaderboard
// ---------------------------------------------------------
export async function claimDailyDiamonds(
  user: StoreUser | null
): Promise<{ awarded: boolean; diamonds: number; totalEarned: number; claim?: DiamondClaim; alreadyClaimed?: boolean }> {
  const dateKey = getTodayDateKey();
  const claimId = buildDailyClaimId(dateKey);

  if (!user) {
    const res = awardGuestDailyDiamonds();
    return {
      awarded: res.awarded,
      alreadyClaimed: !res.awarded,
      diamonds: res.state.diamonds,
      totalEarned: res.state.totalEarned,
      claim: res.awarded ? res.state.claims[0] : undefined,
    };
  }

  const db = await getSqliteDb();
  const existingSum = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT diamonds, total_earned FROM reward_summaries WHERE user_id = ?',
    [user.uid]
  );
  const currentBalance = Number(existingSum?.diamonds || 0);
  const currentTotal = Number(existingSum?.total_earned || 0);

  const existingClaim = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT id FROM diamond_claims WHERE user_id = ? AND id = ?',
    [user.uid, claimId]
  );
  if (existingClaim) {
    return {
      awarded: false,
      alreadyClaimed: true,
      diamonds: currentBalance,
      totalEarned: currentTotal,
    };
  }

  const now = new Date().toISOString();
  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      `INSERT INTO diamond_claims (id, user_id, app_id, app_title, version, amount, claimed_at)
       VALUES (?,?,?,?,?,?,?)`,
      [claimId, user.uid, 'daily-bonus', 'Daily Diamond Check-in', dateKey, DIAMONDS_DAILY_BONUS, now]
    );
    if (existingSum) {
      db.run(
        `UPDATE reward_summaries SET
          diamonds = diamonds + ?,
          total_earned = total_earned + ?,
          downloads_rewarded = downloads_rewarded + 1,
          last_claim_id = ?,
          updated_at = ?
        WHERE user_id = ?`,
        [DIAMONDS_DAILY_BONUS, DIAMONDS_DAILY_BONUS, claimId, now, user.uid]
      );
    } else {
      db.run(
        `INSERT INTO reward_summaries (
          user_id, diamonds, total_earned, downloads_rewarded, last_claim_id, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?)`,
        [user.uid, DIAMONDS_DAILY_BONUS, DIAMONDS_DAILY_BONUS, 1, claimId, now, now]
      );
    }
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    console.warn('Daily diamond claim skipped:', err);
    return { awarded: false, alreadyClaimed: true, diamonds: currentBalance, totalEarned: currentTotal };
  }
  await persistSqliteDb();

  return {
    awarded: true,
    diamonds: currentBalance + DIAMONDS_DAILY_BONUS,
    totalEarned: currentTotal + DIAMONDS_DAILY_BONUS,
    claim: {
      id: claimId,
      userId: user.uid,
      appId: 'daily-bonus',
      appTitle: 'Daily Diamond Check-in',
      version: dateKey,
      amount: DIAMONDS_DAILY_BONUS,
      claimedAt: now,
    },
  };
}

export async function fetchUnlockedAppIds(uid: string | null): Promise<Record<string, boolean>> {
  const userKey = uid || 'guest';
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT app_id FROM user_unlocked_apps WHERE user_id = ?',
    [userKey]
  );
  const map: Record<string, boolean> = {};
  for (const r of rows) {
    const id = String(r.app_id || '');
    if (id) map[id] = true;
  }
  return map;
}

export async function purchaseAppWithDiamonds(
  app: StoreApp,
  user: StoreUser | null
): Promise<{ unlocked: boolean; diamonds: number; reason?: 'insufficient' | 'already_unlocked' }> {
  const price = Math.max(0, Math.floor(app.diamondPrice || 0));
  const userKey = user?.uid || 'guest';
  const db = await getSqliteDb();

  const already = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT app_id FROM user_unlocked_apps WHERE user_id = ? AND app_id = ?',
    [userKey, app.id]
  );
  if (already || price <= 0) {
    return { unlocked: true, diamonds: 0, reason: 'already_unlocked' };
  }

  const now = new Date().toISOString();

  if (!user) {
    const spent = spendGuestDiamonds(app.id, app.title, price);
    if (!spent.spent) {
      return { unlocked: false, diamonds: spent.state.diamonds, reason: 'insufficient' };
    }
    db.run(
      `INSERT OR IGNORE INTO user_unlocked_apps (user_id, app_id, price_paid, unlocked_at)
       VALUES (?,?,?,?)`,
      ['guest', app.id, price, now]
    );
    await persistSqliteDb();
    return { unlocked: true, diamonds: spent.state.diamonds };
  }

  const existingSum = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT diamonds FROM reward_summaries WHERE user_id = ?',
    [user.uid]
  );
  const currentBalance = Number(existingSum?.diamonds || 0);
  if (currentBalance < price) {
    return { unlocked: false, diamonds: currentBalance, reason: 'insufficient' };
  }

  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      `UPDATE reward_summaries SET
        diamonds = diamonds - ?,
        updated_at = ?
      WHERE user_id = ? AND diamonds >= ?`,
      [price, now, user.uid, price]
    );
    db.run(
      `INSERT INTO user_unlocked_apps (user_id, app_id, price_paid, unlocked_at)
       VALUES (?,?,?,?)`,
      [user.uid, app.id, price, now]
    );
    db.run(
      `INSERT INTO diamond_claims (id, user_id, app_id, app_title, version, amount, claimed_at)
       VALUES (?,?,?,?,?,?,?)`,
      [
        `unlock-${app.id}-${Date.now()}`.slice(0, 128),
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
  return { unlocked: true, diamonds: Math.max(0, currentBalance - price) };
}

export async function fetchDiamondsLeaderboard(
  currentUser: StoreUser | null,
  guestTotals: { diamonds: number; totalEarned: number }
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
    ORDER BY r.total_earned DESC, r.diamonds DESC
    LIMIT 50`
  );

  const byUid = new Map<
    string,
    { uid: string; displayName: string; photoURL: string; diamonds: number; totalEarned: number }
  >();

  for (const r of rows) {
    const uid = String(r.uid || '');
    if (!uid) continue;
    byUid.set(uid, {
      uid,
      displayName: String(r.display_name || 'Collector').trim() || 'Collector',
      photoURL: String(r.photo_url || ''),
      diamonds: Math.max(0, Number(r.diamonds || 0)),
      totalEarned: Math.max(0, Number(r.total_earned || 0)),
    });
  }

  const selfUid = currentUser?.uid || 'guest';
  if (currentUser) {
    const existing = byUid.get(currentUser.uid);
    byUid.set(currentUser.uid, {
      uid: currentUser.uid,
      displayName: currentUser.displayName || existing?.displayName || 'You',
      photoURL: currentUser.photoURL || existing?.photoURL || '',
      diamonds: existing?.diamonds ?? 0,
      totalEarned: existing?.totalEarned ?? 0,
    });
  } else {
    byUid.set('guest', {
      uid: 'guest',
      displayName: 'You (Guest)',
      photoURL: '',
      diamonds: Math.max(0, guestTotals.diamonds),
      totalEarned: Math.max(0, guestTotals.totalEarned),
    });
  }

  const sorted = Array.from(byUid.values()).sort((a, b) => {
    if (b.totalEarned !== a.totalEarned) return b.totalEarned - a.totalEarned;
    if (b.diamonds !== a.diamonds) return b.diamonds - a.diamonds;
    if (a.uid === selfUid) return -1;
    if (b.uid === selfUid) return 1;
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
      isCurrentUser: entry.uid === selfUid,
    };
  });
}

// ---------------------------------------------------------
// Notifications & Offers State + Claims
// ---------------------------------------------------------
export async function fetchUserOfferStates(
  uid: string | null
): Promise<Record<string, UserOfferState>> {
  const userKey = uid || 'guest';
  const db = await getSqliteDb();
  const rows = queryRows<Record<string, SqlValue>>(
    db,
    'SELECT * FROM user_offer_states WHERE user_id = ?',
    [userKey]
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
  return map;
}

export async function setUserOfferState(
  uid: string | null,
  offerId: string,
  patch: Partial<Pick<UserOfferState, 'saved' | 'read' | 'dismissed'>>
): Promise<UserOfferState> {
  const userKey = uid || 'guest';
  const db = await getSqliteDb();
  const existing = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT * FROM user_offer_states WHERE user_id = ? AND offer_id = ?',
    [userKey, offerId]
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
      userKey,
      offerId,
      next.saved ? 1 : 0,
      next.read ? 1 : 0,
      next.dismissed ? 1 : 0,
      next.updatedAt,
    ]
  );
  await persistSqliteDb();
  return next;
}

export async function markAllOffersRead(
  uid: string | null,
  offerIds: string[]
): Promise<void> {
  if (offerIds.length === 0) return;
  const userKey = uid || 'guest';
  const db = await getSqliteDb();
  const now = new Date().toISOString();
  db.run('BEGIN TRANSACTION');
  try {
    for (const offerId of offerIds) {
      const existing = queryOne<Record<string, SqlValue>>(
        db,
        'SELECT saved, dismissed FROM user_offer_states WHERE user_id = ? AND offer_id = ?',
        [userKey, offerId]
      );
      db.run(
        `INSERT OR REPLACE INTO user_offer_states (
          user_id, offer_id, saved, is_read, dismissed, updated_at
        ) VALUES (?,?,?,?,?,?)`,
        [
          userKey,
          offerId,
          existing ? Number(existing.saved) : 0,
          1,
          existing ? Number(existing.dismissed) : 0,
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
}

export async function claimOfferReward(
  offer: StoreOfferItem,
  user: StoreUser | null
): Promise<{ awarded: boolean; diamonds: number; claimId: string; claim?: DiamondClaim }> {
  await setUserOfferState(user?.uid ?? null, offer.id, { saved: true, read: true });
  const bonus = Math.max(0, Math.floor(offer.rewardDiamonds || 0));
  const claimId = buildDiamondClaimId(`offer-${offer.id}`, 'reward');
  if (bonus <= 0) {
    return { awarded: false, diamonds: 0, claimId };
  }

  if (!user) {
    const res = awardGuestDiamonds(`offer-${offer.id}`, offer.title, 'reward', bonus);
    return {
      awarded: res.awarded,
      diamonds: res.state.diamonds,
      claimId,
      claim: res.state.claims[0],
    };
  }

  const db = await getSqliteDb();
  const existingSum = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT diamonds FROM reward_summaries WHERE user_id = ?',
    [user.uid]
  );
  const currentBalance = Number(existingSum?.diamonds || 0);
  const existingClaim = queryOne<Record<string, SqlValue>>(
    db,
    'SELECT id FROM diamond_claims WHERE user_id = ? AND id = ?',
    [user.uid, claimId]
  );
  if (existingClaim) {
    return { awarded: false, diamonds: currentBalance, claimId };
  }

  const now = new Date().toISOString();
  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      `INSERT INTO diamond_claims (id, user_id, app_id, app_title, version, amount, claimed_at)
       VALUES (?,?,?,?,?,?,?)`,
      [
        claimId,
        user.uid,
        sanitizeString(offer.appId || `offer-${offer.id}`, FIELD_LIMITS.appIdMax),
        sanitizeString(offer.title, FIELD_LIMITS.titleMax),
        'offer',
        bonus,
        now,
      ]
    );
    if (existingSum) {
      db.run(
        `UPDATE reward_summaries SET
          diamonds = diamonds + ?,
          total_earned = total_earned + ?,
          downloads_rewarded = downloads_rewarded + 1,
          last_claim_id = ?,
          updated_at = ?
        WHERE user_id = ?`,
        [bonus, bonus, claimId, now, user.uid]
      );
    } else {
      db.run(
        `INSERT INTO reward_summaries (
          user_id, diamonds, total_earned, downloads_rewarded, last_claim_id, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?)`,
        [user.uid, bonus, bonus, 1, claimId, now, now]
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
    diamonds: currentBalance + bonus,
    claimId,
    claim: {
      id: claimId,
      userId: user.uid,
      appId: offer.appId || `offer-${offer.id}`,
      appTitle: offer.title,
      version: 'offer',
      amount: bonus,
      claimedAt: now,
    },
  };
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

export async function importSampleCatalog(user: StoreUser): Promise<void> {
  const db = await getSqliteDb();
  const now = new Date().toISOString();
  db.run('BEGIN TRANSACTION');
  try {
    for (const app of SHOWCASE_APPS.slice(0, 6)) {
      db.run(
        `INSERT OR REPLACE INTO apps (
          id, title, tagline, description, category, listing_category,
          release_availability, country_mode, countries_json,
          author_name, owner_id, current_version, release_date,
          file_name, file_size, file_size_bytes, license, platforms_json,
          download_url, github_repo_url, cover_url, cover_preset,
          featured_bg_url, featured_gradient, featured_order, sha256,
          featured, status, download_count, changelog, package_name,
          min_android, apk_arch, age_rating_system, age_rating_value,
          screenshots_json, tags_json, review_note, diamond_price, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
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
          app.authorName === 'BuildShelf Studio' ? 'Studio Store' : app.authorName,
          user.uid,
          app.currentVersion,
          app.releaseDate,
          app.fileName,
          app.fileSize,
          Math.floor(app.fileSizeBytes),
          app.license,
          JSON.stringify(app.platforms),
          app.downloadUrl,
          app.githubRepoUrl,
          app.coverUrl,
          app.coverPreset,
          app.featuredBgUrl || '',
          app.featuredGradient || '',
          app.featuredOrder || 0,
          app.sha256,
          app.featured ? 1 : 0,
          'published',
          Math.max(0, Math.floor(app.downloadCount || 0)),
          app.changelog,
          (app.packageName || '').replace(/^com\.buildshelf\./, 'com.studiostore.'),
          app.minAndroid || 'Android 8.0+',
          app.apkArch || 'universal',
          app.ageRatingSystem || 'PEGI',
          app.ageRatingValue || '3',
          JSON.stringify(app.screenshots || []),
          JSON.stringify(sanitizeTags(app.tags || [])),
          '',
          Math.max(0, Math.floor(app.diamondPrice || 0)),
          now,
          now,
        ]
      );
      const rels = SHOWCASE_RELEASES[app.id] || [];
      for (const rel of rels) {
        db.run(
          `INSERT OR REPLACE INTO releases (
            id, app_id, version, release_date, notes, file_name,
            file_size, download_url, sha256, owner_id, created_at
          ) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          [
            rel.id,
            app.id,
            rel.version,
            rel.releaseDate,
            rel.notes,
            rel.fileName,
            rel.fileSize,
            rel.downloadUrl,
            rel.sha256,
            user.uid,
            now,
          ]
        );
      }
    }
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
  await persistSqliteDb();
}

// ---------------------------------------------------------
// Team & Roles
// ---------------------------------------------------------
export async function fetchAdmins(): Promise<AdminRecord[]> {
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
  if (cleanEmail === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('That email is already the primary store owner.');
  }
  const db = await getSqliteDb();
  db.run(
    `INSERT OR REPLACE INTO staff_emails (email, role, added_by, added_by_email, created_at)
     VALUES (?,?,?,?,?)`,
    [
      cleanEmail,
      role,
      currentUser.uid,
      (currentUser.email || '').slice(0, FIELD_LIMITS.emailMax),
      new Date().toISOString(),
    ]
  );
  await persistSqliteDb();
}

export async function updateAdminEmailRole(email: string, role: StaffRole): Promise<void> {
  const db = await getSqliteDb();
  db.run('UPDATE staff_emails SET role = ? WHERE email = ?', [role, email.trim().toLowerCase()]);
  await persistSqliteDb();
}

export async function removeAdminEmailRecord(email: string): Promise<void> {
  const db = await getSqliteDb();
  db.run('DELETE FROM staff_emails WHERE email = ?', [email.trim().toLowerCase()]);
  await persistSqliteDb();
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
  const db = await getSqliteDb();
  db.run(
    'INSERT OR REPLACE INTO admins (uid, email, role, added_by, created_at) VALUES (?,?,?,?,?)',
    [cleanUid, cleanEmail, role, currentUser.uid, new Date().toISOString()]
  );
  await persistSqliteDb();
}

export async function updateAdminRole(uid: string, role: StaffRole): Promise<void> {
  const db = await getSqliteDb();
  db.run('UPDATE admins SET role = ? WHERE uid = ?', [role, uid]);
  await persistSqliteDb();
}

export async function removeAdminRecord(uid: string): Promise<void> {
  const db = await getSqliteDb();
  db.run('DELETE FROM admins WHERE uid = ?', [uid]);
  await persistSqliteDb();
}
