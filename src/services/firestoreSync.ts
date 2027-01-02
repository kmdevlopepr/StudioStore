import {
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';
import { normalizePromoVideoUrl } from '../utils/youtube.ts';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  BOOTSTRAP_OWNER_EMAILS,
  BOOTSTRAP_OWNER_UID,
  DEFAULT_STORE_CONFIG,
  FIELD_LIMITS,
  FIELD_PATTERNS,
  LISTING_CATEGORY_IDS,
  STUDIO_PASS_DURATION_DAYS,
  isBootstrapOwnerEmail,
  isSupremeOwnerIdentity,
  type AdminEmailRecord,
  type AdminRecord,
  type AppCategory,
  type AppDailyStat,
  type AppReport,
  type AppReview,
  type AppStatus,
  type CountryRuleMode,
  type DeveloperProfile,
  type DeveloperStatus,
  type DiamondClaim,
  type DiamondSummary,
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
  type StaffRole,
  type StoreApp,
  type StoreConfig,
  type StoreOfferItem,
  type StoreUser,
  type TrendingItem,
  type UserBookmark,
  type UserDownload,
  type UserOfferState,
} from '../types.ts';

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (typeof val === 'string' && val.trim()) return val;
  return new Date().toISOString();
}

export function isOnlineWithDb(): boolean {
  return Boolean(db && (typeof navigator === 'undefined' || navigator.onLine));
}

export function hasCloudAuthSession(): boolean {
  return Boolean(auth?.currentUser && auth.currentUser.emailVerified);
}

export function getCloudAuthEmail(): string {
  return (auth?.currentUser?.email || '').trim();
}

function isPermissionDeniedError(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  const msg = error instanceof Error ? error.message : String(error);
  return code === 'permission-denied' || msg.includes('Missing or insufficient permissions');
}

function writeTimestamp(useClientNow: boolean) {
  return useClientNow ? Timestamp.now() : serverTimestamp();
}

function requireCloudWriteSession(actionDesc: string): NonNullable<typeof db> {
  if (!db) {
    throw new Error(`Cloud database is not initialized; cannot ${actionDesc}.`);
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error(`You are offline. Reconnect to the internet to ${actionDesc}.`);
  }
  if (!auth?.currentUser) {
    throw new Error(
      `Sign in to your account (Owner, Developer, or Staff) to ${actionDesc} for all users.`
    );
  }
  if (!auth.currentUser.emailVerified) {
    const userEmail = auth.currentUser.email || 'your account email';
    throw new Error(
      `Please verify your email address (${userEmail}) to ${actionDesc}. Check your inbox for the verification email and click Refresh.`
    );
  }
  return db;
}

function docToStoreApp(data: DocumentData, docId: string): StoreApp {
  return {
    id: typeof data.id === 'string' ? data.id : docId,
    title: typeof data.title === 'string' ? data.title : 'Untitled App',
    tagline: typeof data.tagline === 'string' ? data.tagline : '',
    description: typeof data.description === 'string' ? data.description : '',
    category: (data.category === 'games' || data.category === 'tools'
      ? data.category
      : 'apps') as AppCategory,
    listingCategory:
      typeof data.listingCategory === 'string'
        ? (data.listingCategory as ListingCategoryId)
        : undefined,
    releaseAvailability:
      data.releaseAvailability === 'not_published'
        ? 'not_published'
        : data.releaseAvailability === 'coming_soon'
        ? 'coming_soon'
        : ('available' as ReleaseAvailability),
    countryMode:
      data.countryMode === 'allow' || data.countryMode === 'deny'
        ? data.countryMode
        : ('all' as CountryRuleMode),
    countries: Array.isArray(data.countries) ? data.countries.map(String) : [],
    authorName: typeof data.authorName === 'string' ? data.authorName : 'Studio Store',
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    currentVersion: typeof data.currentVersion === 'string' ? data.currentVersion : '1.0.0',
    releaseDate:
      typeof data.releaseDate === 'string'
        ? data.releaseDate
        : new Date().toISOString().slice(0, 10),
    fileName: typeof data.fileName === 'string' ? data.fileName : 'app.apk',
    fileSize: typeof data.fileSize === 'string' ? data.fileSize : '0 MB',
    fileSizeBytes:
      typeof data.fileSizeBytes === 'number' ? Math.max(0, Math.floor(data.fileSizeBytes)) : 0,
    license: typeof data.license === 'string' ? data.license : 'Free',
    platforms:
      Array.isArray(data.platforms) && data.platforms.length > 0
        ? (data.platforms as Platform[])
        : ['Android'],
    downloadUrl: typeof data.downloadUrl === 'string' ? data.downloadUrl : '',
    githubRepoUrl: typeof data.githubRepoUrl === 'string' ? data.githubRepoUrl : '',
    coverUrl: typeof data.coverUrl === 'string' ? data.coverUrl : '',
    coverPreset: typeof data.coverPreset === 'string' ? data.coverPreset : 'minimal-slate',
    featuredBgUrl: typeof data.featuredBgUrl === 'string' ? data.featuredBgUrl : '',
    promoVideoUrl: typeof data.promoVideoUrl === 'string' ? data.promoVideoUrl : '',
    featuredGradient: typeof data.featuredGradient === 'string' ? data.featuredGradient : '',
    featuredOrder:
      typeof data.featuredOrder === 'number' ? Math.max(0, Math.floor(data.featuredOrder)) : 0,
    sha256: typeof data.sha256 === 'string' ? data.sha256 : '',
    featured: Boolean(data.featured),
    status: (typeof data.status === 'string' ? data.status : 'published') as AppStatus,
    downloadCount:
      typeof data.downloadCount === 'number' ? Math.max(0, Math.floor(data.downloadCount)) : 0,
    changelog: typeof data.changelog === 'string' ? data.changelog : '',
    packageName: typeof data.packageName === 'string' ? data.packageName : '',
    minAndroid: typeof data.minAndroid === 'string' ? data.minAndroid : 'Android 8.0+',
    apkArch: typeof data.apkArch === 'string' ? data.apkArch : 'universal',
    ageRatingSystem: typeof data.ageRatingSystem === 'string' ? data.ageRatingSystem : 'PEGI',
    ageRatingValue: typeof data.ageRatingValue === 'string' ? data.ageRatingValue : '3',
    screenshots: Array.isArray(data.screenshots) ? data.screenshots.map(String) : [],
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    reviewNote: typeof data.reviewNote === 'string' ? data.reviewNote : '',
    diamondPrice:
      typeof data.diamondPrice === 'number'
        ? Math.max(0, Math.min(10000, Math.floor(data.diamondPrice)))
        : 0,
    downloadRewardDiamonds:
      typeof data.downloadRewardDiamonds === 'number'
        ? Math.max(0, Math.min(50000, Math.floor(data.downloadRewardDiamonds)))
        : 0,
    inStudioPass: Boolean(data.inStudioPass),
    passExclusive: Boolean(data.passExclusive),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function docToRelease(data: DocumentData, appId: string, docId: string): Release {
  return {
    id: typeof data.id === 'string' ? data.id : docId,
    appId: typeof data.appId === 'string' ? data.appId : appId,
    version: typeof data.version === 'string' ? data.version : '1.0.0',
    releaseDate: typeof data.releaseDate === 'string' ? data.releaseDate : '',
    notes: typeof data.notes === 'string' ? data.notes : '',
    fileName: typeof data.fileName === 'string' ? data.fileName : 'app.apk',
    fileSize: typeof data.fileSize === 'string' ? data.fileSize : '0 MB',
    downloadUrl: typeof data.downloadUrl === 'string' ? data.downloadUrl : '',
    sha256: typeof data.sha256 === 'string' ? data.sha256 : '',
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    createdAt: toIsoString(data.createdAt),
  };
}

function docToReview(data: DocumentData, appId: string, docId: string): AppReview {
  return {
    id: typeof data.id === 'string' ? data.id : docId,
    appId: typeof data.appId === 'string' ? data.appId : appId,
    userId: typeof data.userId === 'string' ? data.userId : docId,
    userName: typeof data.userName === 'string' ? data.userName : 'Member',
    userPhoto: typeof data.userPhoto === 'string' ? data.userPhoto : '',
    rating:
      typeof data.rating === 'number' ? Math.max(1, Math.min(5, Math.round(data.rating))) : 5,
    comment: typeof data.comment === 'string' ? data.comment : '',
    isPassSubscriber: Boolean(data.isPassSubscriber),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function docToStoreConfig(data: DocumentData): Partial<StoreConfig> {
  return {
    announcementEnabled: Boolean(data.announcementEnabled),
    announcementText: typeof data.announcementText === 'string' ? data.announcementText : '',
    featuredIds: Array.isArray(data.featuredIds) ? data.featuredIds.map(String) : [],
    sectionOrder: Array.isArray(data.sectionOrder) ? data.sectionOrder : undefined,
    categories: Array.isArray(data.categories) ? data.categories : undefined,
    defaultTags: Array.isArray(data.defaultTags) ? data.defaultTags.map(String) : [],
    trendingItems: Array.isArray(data.trendingItems)
      ? (data.trendingItems as TrendingItem[])
      : undefined,
    offers: Array.isArray(data.offers) ? (data.offers as StoreOfferItem[]) : undefined,
    hideDefaultCatalog:
      typeof data.hideDefaultCatalog === 'boolean' ? data.hideDefaultCatalog : undefined,
    hiddenDefaultAppIds: Array.isArray(data.hiddenDefaultAppIds)
      ? data.hiddenDefaultAppIds.map(String)
      : undefined,
    updatedAt: data.updatedAt ? toIsoString(data.updatedAt) : undefined,
  };
}

function isValidUrlForRules(url: string): string {
  const trimmed = (url || '')
    .trim()
    .replace(/^https?:\/\//i, (m) => m.toLowerCase())
    .slice(0, FIELD_LIMITS.urlMax);
  if (!trimmed) return '';
  if (FIELD_PATTERNS.httpOrEmpty.test(trimmed)) return trimmed;
  return '';
}

const SAFE_DATA_IMAGE_PREFIX = /^data:image\/(png|jpeg|jpg|webp|gif|avif|bmp|x-icon|vnd\.microsoft\.icon|svg\+xml);base64,[A-Za-z0-9+/=]+$/i;

function isValidCoverForRules(url: string): string {
  const trimmed = (url || '').trim().replace(/^https?:\/\//i, (m) => m.toLowerCase());
  if (!trimmed) return '';
  if (
    trimmed.length >= 24 &&
    trimmed.length <= FIELD_LIMITS.coverDataUrlMax &&
    SAFE_DATA_IMAGE_PREFIX.test(trimmed)
  ) {
    return trimmed;
  }
  if (trimmed.length <= FIELD_LIMITS.urlMax && FIELD_PATTERNS.httpOrEmpty.test(trimmed)) {
    return trimmed;
  }
  return '';
}

function isValidGithubForRules(url: string): string {
  const trimmed = (url || '').trim().slice(0, FIELD_LIMITS.urlMax);
  if (!trimmed) return '';
  if (/^https:\/\/github\.com\/[^\s]+$/i.test(trimmed)) {
    return trimmed.replace(/^https:\/\/github\.com\//i, 'https://github.com/');
  }
  return '';
}

/** Public published apps query (matches firestore.rules list condition: status == 'published'). */
export async function fetchCloudPublishedApps(): Promise<StoreApp[] | null> {
  if (!isOnlineWithDb() || !db) return null;
  const path = 'apps';
  try {
    const q = query(collection(db, path), where('status', '==', 'published'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToStoreApp(d.data(), d.id));
  } catch (error) {
    console.warn('Cloud catalog fetch failed:', error);
    return null;
  }
}

/** Staff full catalog query (only call when signed in as verified staff). */
export async function fetchCloudStaffApps(): Promise<StoreApp[] | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return null;
  const path = 'apps';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToStoreApp(d.data(), d.id));
  } catch (error) {
    console.warn('Cloud staff catalog fetch skipped:', error);
    return null;
  }
}

/** Developer's own listings (matches firestore.rules ownerId == request.auth.uid). */
export async function fetchCloudDeveloperApps(uid: string): Promise<StoreApp[] | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== uid) return null;
  const path = 'apps';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToStoreApp(d.data(), d.id));
  } catch (error) {
    console.warn('Cloud developer apps fetch skipped:', error);
    return null;
  }
}

/**
 * Subscribe to live published apps updates for all visitors/installers.
 * Bounded to 60 documents; always includes error handler per Firebase guidelines.
 */
export function subscribeCloudPublishedApps(
  onUpdate: (apps: StoreApp[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db) return () => {};
  const path = 'apps';
  const q = query(collection(db, path), where('status', '==', 'published'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => docToStoreApp(d.data(), d.id)));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

/**
 * Subscribe to full staff catalog updates (drafts + pending + published) when signed in as staff.
 */
export function subscribeCloudStaffApps(
  onUpdate: (apps: StoreApp[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db || !auth?.currentUser?.emailVerified) return () => {};
  const path = 'apps';
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => docToStoreApp(d.data(), d.id)));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

/** Fetch global storefront config (/storeConfig/main). */
export async function fetchCloudStoreConfig(): Promise<Partial<StoreConfig> | null> {
  if (!isOnlineWithDb() || !db) return null;
  try {
    const snap = await getDoc(doc(db, 'storeConfig', 'main'));
    if (!snap.exists()) return null;
    return docToStoreConfig(snap.data());
  } catch (error) {
    console.warn('Cloud storeConfig fetch skipped:', error);
    return null;
  }
}

/** Subscribe to live storefront configuration changes (/storeConfig/main). */
export function subscribeCloudStoreConfig(
  onUpdate: (cfg: Partial<StoreConfig> | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db) return () => {};
  const path = 'storeConfig/main';
  return onSnapshot(
    doc(db, 'storeConfig', 'main'),
    (snap) => {
      onUpdate(snap.exists() ? docToStoreConfig(snap.data()) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

/** Save global storefront config (matches isValidStoreConfig keys & constraints verbatim). */
export async function saveCloudStoreConfig(config: StoreConfig): Promise<void> {
  const firestore = requireCloudWriteSession('save storefront settings');
  const path = 'storeConfig/main';
  const validSections = new Set([
    'featured',
    'trending',
    'suggested',
    'apps',
    'tools',
    'games',
    'recent',
  ]);
  const validCats = new Set(['apps', 'tools', 'games']);
  const sectionOrder = config.sectionOrder.filter((s) => validSections.has(s)).slice(0, 10);
  const categories = config.categories.filter((c) => validCats.has(c)).slice(0, 10);

  const featuredIds = (config.featuredIds || [])
    .map((id) => String(id || '').trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 12);

  const defaultTags = (config.defaultTags || [])
    .map((t) => String(t || '').trim().slice(0, FIELD_LIMITS.tagMax))
    .filter(Boolean)
    .slice(0, 24);

  const trendingItems = (config.trendingItems || []).slice(0, 6).map((item, idx) => ({
    id:
      String(item.id || `trend-${idx + 1}`)
        .replace(/[^a-zA-Z0-9_-]/g, '-')
        .slice(0, 64) || `trend-${idx + 1}`,
    eyebrow: String(item.eyebrow || '').slice(0, 40),
    title: (String(item.title || 'Featured').trim() || 'Featured').slice(0, 100),
    subtitle: String(item.subtitle || '').slice(0, 220),
    imageUrl: isValidCoverForRules(item.imageUrl || ''),
    appId: String(item.appId || '').slice(0, 80),
    ctaLabel: String(item.ctaLabel || 'Open').slice(0, 32),
    enabled: Boolean(item.enabled),
  }));

  const offers = (config.offers || []).slice(0, FIELD_LIMITS.offersMax).map((offer, idx) => {
    const cleanId =
      String(offer.id || `offer-${idx + 1}`)
        .replace(/[^a-zA-Z0-9_-]/g, '-')
        .slice(0, 64) || `offer-${idx + 1}`;
    const kind: OfferItemKind = offer.kind === 'notification' ? 'notification' : 'offer';
    const rawBadge = String(offer.badgeKind || 'gift');
    const badgeKind: OfferBadgeKind =
      rawBadge === 'diamonds' || rawBadge === 'app' || rawBadge === 'store' || rawBadge === 'cleanup'
        ? rawBadge
        : 'gift';
    const rawTarget = String(offer.targetSection || '');
    const validTarget =
      rawTarget === 'apps' ||
      rawTarget === 'games' ||
      rawTarget === 'tools' ||
      rawTarget === 'updates' ||
      rawTarget === 'downloads'
        ? rawTarget
        : '';

    return {
      id: cleanId,
      kind,
      badgeKind,
      title: (String(offer.title || 'Special Offer').trim() || 'Special Offer').slice(0, 120),
      summary: String(offer.summary || '').slice(0, 240),
      description: String(offer.description || '').slice(0, 1000),
      terms: String(offer.terms || '').slice(0, 1000),
      howToUse: Array.isArray(offer.howToUse)
        ? offer.howToUse
            .map((s) => String(s || '').trim().slice(0, 220))
            .filter(Boolean)
            .slice(0, 6)
        : [],
      endsAtLabel: String(offer.endsAtLabel || '').slice(0, 60),
      endsAt: String(offer.endsAt || '').slice(0, FIELD_LIMITS.isoTimestampMax),
      createdAt: String(offer.createdAt || new Date().toISOString()).slice(0, FIELD_LIMITS.isoTimestampMax),
      appId: String(offer.appId || '').slice(0, 80),
      eligibleAppIds: Array.isArray(offer.eligibleAppIds)
        ? offer.eligibleAppIds
            .map((s) => String(s || '').trim().slice(0, 80))
            .filter(Boolean)
            .slice(0, 12)
        : [],
      rewardDiamonds: toSafeInt(offer.rewardDiamonds, 0, 5000),
      bannerUrl: isValidCoverForRules(offer.bannerUrl || ''),
      targetSection: validTarget,
      enabled: offer.enabled !== false,
    };
  });

  const hiddenDefaultAppIds = (config.hiddenDefaultAppIds || [])
    .map((id) => String(id || '').trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 20);

  const buildStoreConfigPayload = (useClientNow: boolean) => ({
    announcementEnabled: Boolean(config.announcementEnabled),
    announcementText: (config.announcementText || '').slice(0, 240),
    featuredIds,
    sectionOrder: sectionOrder.length > 0 ? sectionOrder : ['featured', 'apps', 'tools', 'games'],
    categories: categories.length > 0 ? categories : ['apps', 'tools', 'games'],
    defaultTags,
    trendingItems,
    offers,
    hideDefaultCatalog: Boolean(config.hideDefaultCatalog),
    hiddenDefaultAppIds,
    updatedAt: writeTimestamp(useClientNow),
  });

  const storeConfigRef = doc(firestore, 'storeConfig', 'main');
  const samplePayload = buildStoreConfigPayload(false);

  try {
    await setDoc(storeConfigRef, samplePayload);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      const currentUser = auth!.currentUser!;
      let tokenEmail = '';
      let tokenVerified: boolean | null = null;
      let provider = '';
      try {
        const tokenRes = await currentUser.getIdTokenResult(true);
        tokenEmail = typeof tokenRes.claims.email === 'string' ? tokenRes.claims.email : '';
        tokenVerified = tokenRes.claims.email_verified === true;
        provider = String(tokenRes.signInProvider || '');
      } catch {
        // Continue to retry check
      }

      if (tokenVerified === false) {
        throw new Error(
          `Your login token email (${tokenEmail || currentUser.email || 'unknown'}) is not verified yet on the server. Open the verification link in your inbox, or sign out and back in with Google.`
        );
      }

      try {
        await setDoc(storeConfigRef, buildStoreConfigPayload(false));
        return;
      } catch {
        try {
          await setDoc(storeConfigRef, buildStoreConfigPayload(true));
          return;
        } catch (retryErr) {
          const retryCode = (retryErr as { code?: string })?.code || 'none';
          throw new Error(
            `Store denied write on ${path} (code=${retryCode}, tokenEmail=${tokenEmail || 'none'}, verified=${String(tokenVerified)}, provider=${provider || 'none'}, trends=${trendingItems.length}, offers=${offers.length}, featured=${featuredIds.length}, sections=${samplePayload.sectionOrder.length}). Only the Store Owner or Full Admins can initialize global storefront settings.`
          );
        }
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Push a StoreApp to Firestore matching firestore.rules `isValidApp(data)` verbatim.
 * Checks if the document already exists in Firestore so edits to local-only items
 * cleanly create them in the cloud without triggering NOT_FOUND or immutable-field errors.
 */
function toSafeInt(value: unknown, min = 0, max?: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  const floored = Math.floor(n);
  if (floored < min) return min;
  if (typeof max === 'number' && floored > max) return max;
  return floored;
}

function summarizeMediaField(value: unknown): string {
  if (typeof value !== 'string') return `type:${typeof value}`;
  if (!value) return 'empty';
  if (value.startsWith('data:')) {
    const comma = value.indexOf(',');
    const header = comma > 0 ? value.slice(0, comma + 1) : value.slice(0, 32);
    return `${header}(len=${value.length})`;
  }
  return `url(len=${value.length})`;
}

function findAppRuleViolations(
  appId: string,
  payload: Record<string, unknown>,
  uid: string,
  isCreate: boolean
): string[] {
  const issues: string[] = [];
  if (!appId || appId.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(appId)) {
    issues.push(`id="${appId}"`);
  }
  if (isCreate) {
    const requiredKeys = [
      'id', 'title', 'tagline', 'description', 'category', 'authorName',
      'ownerId', 'currentVersion', 'releaseDate', 'fileName', 'fileSize',
      'fileSizeBytes', 'license', 'platforms', 'downloadUrl', 'githubRepoUrl',
      'coverUrl', 'coverPreset', 'sha256', 'featured', 'status',
      'downloadCount', 'changelog', 'createdAt', 'updatedAt',
    ];
    const allowedKeys = new Set([
      'id', 'title', 'tagline', 'description', 'category', 'listingCategory',
      'releaseAvailability', 'countryMode', 'countries', 'authorName',
      'ownerId', 'currentVersion', 'releaseDate', 'fileName', 'fileSize',
      'fileSizeBytes', 'license', 'platforms', 'downloadUrl', 'githubRepoUrl',
      'coverUrl', 'coverPreset', 'featuredBgUrl', 'promoVideoUrl', 'featuredGradient',
      'featuredOrder', 'sha256', 'featured', 'status',
      'downloadCount', 'changelog', 'packageName', 'minAndroid', 'apkArch',
      'ageRatingSystem', 'ageRatingValue', 'screenshots', 'tags',
      'reviewNote', 'diamondPrice', 'downloadRewardDiamonds', 'inStudioPass', 'passExclusive', 'createdAt', 'updatedAt',
    ]);
    for (const k of requiredKeys) {
      if (!(k in payload)) issues.push(`missingKey:${k}`);
    }
    for (const k of Object.keys(payload)) {
      if (!allowedKeys.has(k)) issues.push(`extraKey:${k}`);
    }
  }
  const strChecks: [string, number, number][] = [
    ['title', 1, 80],
    ['tagline', 1, 140],
    ['description', 1, 4000],
    ['authorName', 1, 80],
    ['fileName', 1, 160],
    ['fileSize', 1, 32],
    ['license', 1, 40],
    ['coverPreset', 0, 64],
    ['changelog', 0, 2000],
    ['featuredGradient', 0, 160],
    ['minAndroid', 0, 32],
    ['apkArch', 0, 32],
    ['ageRatingSystem', 0, 24],
    ['ageRatingValue', 0, 24],
    ['reviewNote', 0, 500],
  ];
  for (const [key, min, max] of strChecks) {
    if (!isCreate && !(key in payload)) continue;
    const val = payload[key];
    if (typeof val !== 'string' || val.length < min || val.length > max) {
      issues.push(`${key}(len=${typeof val === 'string' ? val.length : typeof val})`);
    }
  }
  const validCover = (v: unknown): boolean => {
    if (typeof v !== 'string') return false;
    if (v.length <= 500 && FIELD_PATTERNS.httpOrEmpty.test(v)) {
      return true;
    }
    return (
      v.length >= 24 &&
      v.length <= FIELD_LIMITS.coverDataUrlMax &&
      SAFE_DATA_IMAGE_PREFIX.test(v)
    );
  };
  if (!validCover(payload.coverUrl)) issues.push(`coverUrl:${summarizeMediaField(payload.coverUrl)}`);
  if ('featuredBgUrl' in payload && !validCover(payload.featuredBgUrl)) {
    issues.push(`featuredBgUrl:${summarizeMediaField(payload.featuredBgUrl)}`);
  }
  if (Array.isArray(payload.screenshots)) {
    if (payload.screenshots.length > 8) issues.push(`screenshots.len=${payload.screenshots.length}`);
    payload.screenshots.forEach((shot, idx) => {
      if (!validCover(shot)) {
        issues.push(`screenshots[${idx}]:${summarizeMediaField(shot)}`);
      }
    });
  }
  if ('promoVideoUrl' in payload) {
    const pv = payload.promoVideoUrl;
    if (typeof pv !== 'string' || pv.length > 500 || !FIELD_PATTERNS.httpOrEmpty.test(pv)) {
      issues.push(`promoVideoUrl:${summarizeMediaField(pv)}`);
    }
  }
  const dl = payload.downloadUrl;
  if (typeof dl !== 'string' || dl.length > 500 || !FIELD_PATTERNS.httpOrEmpty.test(dl)) {
    issues.push(`downloadUrl:${summarizeMediaField(dl)}`);
  }
  const gh = payload.githubRepoUrl;
  if (
    typeof gh !== 'string' ||
    gh.length > 500 ||
    !(gh === '' || /^https:\/\/github\.com\/\S+$/i.test(gh))
  ) {
    issues.push(`githubRepoUrl:${summarizeMediaField(gh)}`);
  }
  const ver = payload.currentVersion;
  if (typeof ver !== 'string' || ver.length < 1 || ver.length > 32 || !/^[0-9a-zA-Z._+-]+$/.test(ver)) {
    issues.push(`currentVersion="${String(ver)}"`);
  }
  const rd = payload.releaseDate;
  if (typeof rd !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rd)) {
    issues.push(`releaseDate="${String(rd)}"`);
  }
  const sha = payload.sha256;
  if (typeof sha !== 'string' || (sha !== '' && !/^[a-fA-F0-9]{64}$/.test(sha))) {
    issues.push(`sha256(len=${typeof sha === 'string' ? sha.length : typeof sha})`);
  }
  const pkg = payload.packageName;
  if (
    typeof pkg === 'string' &&
    pkg !== '' &&
    (pkg.length > 120 || !/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(pkg))
  ) {
    issues.push(`packageName="${pkg}"`);
  }
  if (
    'listingCategory' in payload &&
    (typeof payload.listingCategory !== 'string' ||
      !(LISTING_CATEGORY_IDS as readonly string[]).includes(payload.listingCategory))
  ) {
    issues.push(`listingCategory="${String(payload.listingCategory)}"`);
  }
  if (
    'releaseAvailability' in payload &&
    payload.releaseAvailability !== 'available' &&
    payload.releaseAvailability !== 'coming_soon' &&
    payload.releaseAvailability !== 'not_published'
  ) {
    issues.push(`releaseAvailability="${String(payload.releaseAvailability)}"`);
  }
  if (
    'countryMode' in payload &&
    payload.countryMode !== 'all' &&
    payload.countryMode !== 'allow' &&
    payload.countryMode !== 'deny'
  ) {
    issues.push(`countryMode="${String(payload.countryMode)}"`);
  }
  if ('countries' in payload) {
    const c = payload.countries;
    if (
      !Array.isArray(c) ||
      c.length > 60 ||
      (c.length > 0 && (typeof c[0] !== 'string' || !/^[A-Z]{2}$/.test(c[0])))
    ) {
      issues.push(`countries=${JSON.stringify(c)}`);
    }
  }
  if ('tags' in payload) {
    const t = payload.tags;
    if (
      !Array.isArray(t) ||
      t.length > 10 ||
      (t.length > 0 && (typeof t[0] !== 'string' || t[0].length > 32))
    ) {
      issues.push(`tags=${JSON.stringify(t)}`);
    }
  }
  if ('featured' in payload && typeof payload.featured !== 'boolean') {
    issues.push(`featured=${String(payload.featured)}`);
  }
  if ('inStudioPass' in payload && typeof payload.inStudioPass !== 'boolean') {
    issues.push(`inStudioPass=${String(payload.inStudioPass)}`);
  }
  if ('passExclusive' in payload && typeof payload.passExclusive !== 'boolean') {
    issues.push(`passExclusive=${String(payload.passExclusive)}`);
  }
  const intChecks: [string, number, number | undefined][] = [
    ['fileSizeBytes', 0, undefined],
    ['featuredOrder', 0, 999],
    ['diamondPrice', 0, 10000],
    ['downloadRewardDiamonds', 0, 50000],
  ];
  for (const [key, min, max] of intChecks) {
    if (key in payload) {
      const val = payload[key];
      if (
        typeof val !== 'number' ||
        !Number.isInteger(val) ||
        val < min ||
        (typeof max === 'number' && val > max)
      ) {
        issues.push(`${key}=${String(val)}`);
      }
    }
  }
  if (isCreate) {
    if (payload.id !== appId) issues.push(`idMismatch`);
    if (payload.ownerId !== uid) issues.push(`ownerIdMismatch`);
    if (payload.downloadCount !== 0) issues.push(`downloadCount=${String(payload.downloadCount)}`);
  }
  const allowedPlats = new Set(['Windows', 'macOS', 'Linux', 'Android', 'iOS', 'Web']);
  if (
    !Array.isArray(payload.platforms) ||
    payload.platforms.length < 1 ||
    payload.platforms.length > 6 ||
    typeof payload.platforms[0] !== 'string' ||
    payload.platforms.some((p) => typeof p !== 'string' || !allowedPlats.has(p))
  ) {
    issues.push(`platforms=${JSON.stringify(payload.platforms)}`);
  }
  if (
    typeof payload.status !== 'string' ||
    !['published', 'draft', 'pending_review', 'unpublished'].includes(payload.status)
  ) {
    issues.push(`status="${String(payload.status)}"`);
  }
  if (
    typeof payload.category !== 'string' ||
    !['apps', 'tools', 'games'].includes(payload.category)
  ) {
    issues.push(`category="${String(payload.category)}"`);
  }
  return issues;
}

export async function upsertCloudApp(
  app: StoreApp,
  isStaffWrite = true,
  options?: { preferCreate?: boolean }
): Promise<void> {
  const firestore = requireCloudWriteSession('publish app to the live store');
  const currentUser = auth!.currentUser!;
  const appId = (app.id || '').trim();
  if (!appId || appId.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(appId)) {
    throw new Error(
      `Invalid Store ID "${appId || '(empty)'}". Use 1-80 letters, numbers, hyphens, or underscores.`
    );
  }
  const path = `apps/${appId}`;
  const ref = doc(firestore, 'apps', appId);

  const validSha = FIELD_PATTERNS.sha256.test((app.sha256 || '').trim())
    ? (app.sha256 || '').trim()
    : '';
  const rawPkg = (app.packageName || '').trim();
  const safePkg =
    rawPkg.length > 0 &&
    rawPkg.length <= 120 &&
    /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(rawPkg)
      ? rawPkg
      : '';
  const safePlatforms = (app.platforms || ['Android']).filter((p) =>
    ['Windows', 'macOS', 'Linux', 'Android', 'iOS', 'Web'].includes(p)
  );
  const safeShots = (app.screenshots || [])
    .map((s) => isValidCoverForRules(s))
    .filter(Boolean)
    .slice(0, FIELD_LIMITS.screenshotsCountMax);
  const safeTags = Array.from(
    new Set(
      (app.tags || [])
        .map((t) => String(t || '').trim().toLowerCase().slice(0, FIELD_LIMITS.tagMax))
        .filter(Boolean)
    )
  ).slice(0, FIELD_LIMITS.tagsCountMax);

  const safeCountries =
    app.countryMode === 'allow' || app.countryMode === 'deny'
      ? (app.countries || [])
          .map((c) => String(c || '').trim().toUpperCase())
          .filter((c) => /^[A-Z]{2}$/.test(c))
          .slice(0, 60)
      : [];

  const listingCat = (LISTING_CATEGORY_IDS as readonly string[]).includes(
    app.listingCategory || ''
  )
    ? (app.listingCategory as ListingCategoryId)
    : app.category === 'games' || app.category === 'tools'
    ? app.category
    : 'apps';

  const normalizedPromoVideo = normalizePromoVideoUrl(app.promoVideoUrl);
  const allowedAppKeysSet = new Set([
    'id', 'title', 'tagline', 'description', 'category', 'listingCategory',
    'releaseAvailability', 'countryMode', 'countries', 'authorName',
    'ownerId', 'currentVersion', 'releaseDate', 'fileName', 'fileSize',
    'fileSizeBytes', 'license', 'platforms', 'downloadUrl', 'githubRepoUrl',
    'coverUrl', 'coverPreset', 'featuredBgUrl', 'promoVideoUrl', 'featuredGradient',
    'featuredOrder', 'sha256', 'featured', 'status',
    'downloadCount', 'changelog', 'packageName', 'minAndroid', 'apkArch',
    'ageRatingSystem', 'ageRatingValue', 'screenshots', 'tags',
    'reviewNote', 'diamondPrice', 'downloadRewardDiamonds', 'inStudioPass', 'passExclusive', 'createdAt', 'updatedAt',
  ]);

  const buildAppPayloads = (useClientNow: boolean, extraKeysToDelete: string[] = []) => {
    const editableFields: Record<string, unknown> = {
      title: (app.title || 'Untitled').trim().slice(0, 80) || 'Untitled',
      tagline: (app.tagline || app.title || 'Android app').trim().slice(0, 140) || 'Android app',
      description:
        (app.description || app.tagline || app.title || 'Android application.')
          .trim()
          .slice(0, 4000) || 'Android application.',
      category: app.category === 'games' || app.category === 'tools' ? app.category : 'apps',
      listingCategory: listingCat,
      releaseAvailability:
        app.releaseAvailability === 'not_published'
          ? 'not_published'
          : app.releaseAvailability === 'coming_soon'
          ? 'coming_soon'
          : 'available',
      countryMode:
        app.countryMode === 'allow' || app.countryMode === 'deny' ? app.countryMode : 'all',
      countries: safeCountries,
      authorName: (app.authorName || 'Studio Store').trim().slice(0, 80) || 'Studio Store',
      currentVersion:
        FIELD_PATTERNS.version.test((app.currentVersion || '').trim())
          ? app.currentVersion.trim().slice(0, 32)
          : '1.0.0',
      releaseDate: /^\d{4}-\d{2}-\d{2}$/.test((app.releaseDate || '').trim())
        ? app.releaseDate.trim()
        : new Date().toISOString().slice(0, 10),
      fileName: (app.fileName || 'app.apk').trim().slice(0, 160) || 'app.apk',
      fileSize: (app.fileSize || '0 MB').trim().slice(0, 32) || '0 MB',
      fileSizeBytes: toSafeInt(app.fileSizeBytes, 0),
      license: (app.license || 'Free').trim().slice(0, 40) || 'Free',
      platforms: safePlatforms.length > 0 ? safePlatforms.slice(0, 6) : ['Android'],
      downloadUrl: isValidUrlForRules(app.downloadUrl || ''),
      githubRepoUrl: isValidGithubForRules(app.githubRepoUrl || ''),
      coverUrl: isValidCoverForRules(app.coverUrl || ''),
      coverPreset: (app.coverPreset || 'minimal-slate').slice(0, 64),
      featuredBgUrl: isValidCoverForRules(app.featuredBgUrl || ''),
      promoVideoUrl: normalizedPromoVideo ? isValidUrlForRules(normalizedPromoVideo) : '',
      sha256: validSha,
      status: ['published', 'draft', 'pending_review', 'unpublished'].includes(app.status)
        ? app.status
        : isStaffWrite
        ? 'published'
        : 'draft',
      changelog: (app.changelog || '').slice(0, 2000),
      packageName: safePkg,
      minAndroid: (app.minAndroid || 'Android 8.0+').slice(0, 32),
      apkArch: (app.apkArch || 'universal').slice(0, 32),
      ageRatingSystem: (app.ageRatingSystem || 'PEGI').slice(0, 24),
      ageRatingValue: (app.ageRatingValue || '3').slice(0, 24),
      screenshots: safeShots,
      tags: safeTags,
      updatedAt: writeTimestamp(useClientNow),
    };

    if (isStaffWrite) {
      editableFields.featured = Boolean(app.featured);
      editableFields.featuredGradient = (app.featuredGradient || '').slice(0, 160);
      editableFields.featuredOrder = toSafeInt(app.featuredOrder, 0, 999);
      editableFields.reviewNote = (app.reviewNote || '').slice(0, 500);
      editableFields.diamondPrice = toSafeInt(app.diamondPrice, 0, 10000);
      editableFields.downloadRewardDiamonds = toSafeInt(app.downloadRewardDiamonds, 0, 50000);
      editableFields.inStudioPass = Boolean(app.inStudioPass || app.passExclusive);
      editableFields.passExclusive = Boolean(app.passExclusive);
    }

    for (const staleKey of extraKeysToDelete) {
      if (staleKey && !allowedAppKeysSet.has(staleKey) && !(staleKey in editableFields)) {
        editableFields[staleKey] = deleteField();
      }
    }

    const createPayload: Record<string, unknown> = {
      id: appId,
      ...editableFields,
      featured: isStaffWrite ? Boolean(app.featured) : false,
      featuredGradient: isStaffWrite ? (app.featuredGradient || '').slice(0, 160) : '',
      featuredOrder: isStaffWrite ? toSafeInt(app.featuredOrder, 0, 999) : 0,
      reviewNote: '',
      diamondPrice: isStaffWrite ? toSafeInt(app.diamondPrice, 0, 10000) : 0,
      downloadRewardDiamonds: isStaffWrite ? toSafeInt(app.downloadRewardDiamonds, 0, 50000) : 0,
      inStudioPass: isStaffWrite ? Boolean(app.inStudioPass || app.passExclusive) : false,
      passExclusive: isStaffWrite ? Boolean(app.passExclusive) : false,
      ownerId: currentUser.uid,
      downloadCount: 0,
      createdAt: writeTimestamp(useClientNow),
    };

    return { editableFields, createPayload };
  };

  const areCloudFieldValuesEqual = (a: unknown, b: unknown): boolean => {
    if (Object.is(a, b)) return true;
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i += 1) {
        if (!areCloudFieldValuesEqual(a[i], b[i])) return false;
      }
      return true;
    }
    return false;
  };

  let attemptedCreate = Boolean(options?.preferCreate);
  let lastUnknownPrevKeys: string[] = [];
  let lastPrevDiag = '';
  let lastPrevData: DocumentData | null = null;
  let lastPatchKeys: string[] = [];
  let lastDiffPatch: Record<string, unknown> = {};

  const performWrite = async (useClientNow = false): Promise<{
    editableFields: Record<string, unknown>;
    createPayload: Record<string, unknown>;
    skippedNoOp: boolean;
  }> => {
    if (options?.preferCreate) {
      attemptedCreate = true;
      lastPrevData = null;
      lastPatchKeys = [];
      lastDiffPatch = {};
      const { editableFields, createPayload } = buildAppPayloads(useClientNow);
      await setDoc(ref, createPayload);
      return { editableFields, createPayload, skippedNoOp: false };
    }
    let exists = false;
    let prevData: DocumentData | null = null;
    let extraKeys: string[] = [];
    try {
      const existingSnap = await getDoc(ref);
      exists = existingSnap.exists();
      if (exists) {
        prevData = existingSnap.data() || {};
        lastPrevData = prevData;
        extraKeys = Object.keys(prevData).filter((k) => !allowedAppKeysSet.has(k));
        lastUnknownPrevKeys = extraKeys;
        lastPrevDiag = `prevId=${String(prevData.id === appId)},prevOwner=${Boolean(prevData.ownerId)},prevCreated=${Boolean(prevData.createdAt)},prevDl=${String(prevData.downloadCount)}`;
      }
    } catch {
      // If get fails on a non-existent doc for a developer, fall through to setDoc create.
      exists = false;
    }
    const { editableFields, createPayload } = buildAppPayloads(useClientNow, extraKeys);
    if (!exists || !prevData) {
      attemptedCreate = true;
      lastPrevData = null;
      lastPatchKeys = [];
      lastDiffPatch = {};
      await setDoc(ref, createPayload);
      return { editableFields, createPayload, skippedNoOp: false };
    }

    attemptedCreate = false;
    const diffPatch: Record<string, unknown> = {};
    for (const [key, nextVal] of Object.entries(editableFields)) {
      if (key === 'updatedAt') continue;
      if (extraKeys.includes(key)) {
        diffPatch[key] = nextVal;
        continue;
      }
      if (!areCloudFieldValuesEqual(prevData[key], nextVal)) {
        diffPatch[key] = nextVal;
      }
    }
    if (prevData.id !== appId) diffPatch.id = appId;
    if (typeof prevData.ownerId !== 'string' || !prevData.ownerId) {
      diffPatch.ownerId = currentUser.uid;
    }
    if (typeof prevData.downloadCount !== 'number' || !Number.isInteger(prevData.downloadCount) || prevData.downloadCount < 0) {
      diffPatch.downloadCount = 0;
    }
    if (!(prevData.createdAt instanceof Timestamp)) {
      diffPatch.createdAt = writeTimestamp(useClientNow);
    }
    if (Object.keys(diffPatch).length === 0) {
      lastPatchKeys = [];
      lastDiffPatch = {};
      return { editableFields, createPayload, skippedNoOp: true };
    }
    diffPatch.updatedAt = editableFields.updatedAt;
    lastPatchKeys = Object.keys(diffPatch);
    lastDiffPatch = diffPatch;
    await updateDoc(ref, diffPatch);
    return { editableFields, createPayload, skippedNoOp: false };
  };

  try {
    await performWrite(false);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      let tokenEmail = '';
      let tokenVerified: boolean | null = null;
      let provider = '';
      try {
        const tokenRes = await currentUser.getIdTokenResult(true);
        tokenEmail = typeof tokenRes.claims.email === 'string' ? tokenRes.claims.email : '';
        tokenVerified = tokenRes.claims.email_verified === true;
        provider = String(tokenRes.signInProvider || '');
      } catch {
        // Continue to retry check
      }

      if (tokenVerified === false) {
        throw new Error(
          `Your login token email (${tokenEmail || currentUser.email || 'unknown'}) is not verified yet on the server. Open the verification link in your inbox, or sign out and back in with Google.`
        );
      }

      let getStatus = 'unchecked';
      let alreadyExists = false;
      try {
        const snap = await getDoc(ref);
        alreadyExists = snap.exists();
        getStatus = alreadyExists ? 'exists' : 'missing';
      } catch (readErr) {
        const readCode = (readErr as { code?: string })?.code || 'err';
        getStatus = `denied:${readCode}`;
      }

      if (options?.preferCreate && alreadyExists) {
        throw new Error(
          `An app with Store ID "${appId}" already exists in the live store. Choose a different Store ID or edit the existing app.`
        );
      }

      try {
        await performWrite(false);
        return;
      } catch (serverTsErr) {
        const { editableFields, createPayload } = buildAppPayloads(false);
        const checkedPayload = attemptedCreate
          ? createPayload
          : { ...(lastPrevData || {}), ...editableFields, ...lastDiffPatch };
        const issues = findAppRuleViolations(
          appId,
          checkedPayload,
          currentUser.uid,
          attemptedCreate
        );
        if (issues.length > 0) {
          throw new Error(
            `Store rejected app fields for ${path}: ${issues.join(', ')}. Fix those fields and try again.`
          );
        }

        // If serverTimestamp() fails rule evaluation on Firestore Enterprise, fall back to Timestamp.now()
        try {
          await performWrite(true);
          return;
        } catch (retryErr) {
          const retryCode = (retryErr as { code?: string })?.code || 'none';
          const serverTsCode = (serverTsErr as { code?: string })?.code || 'none';

          let cfgStatus = 'unchecked';
          try {
            const cfgSnap = await getDoc(doc(firestore, 'storeConfig', 'main'));
            cfgStatus = cfgSnap.exists() ? 'exists' : 'missing';
          } catch (cfgErr) {
            cfgStatus = `denied:${(cfgErr as { code?: string })?.code || 'err'}`;
          }

          let admRead = 'unchecked';
          const emailId = (tokenEmail || currentUser.email || '').trim().toLowerCase();
          if (emailId) {
            try {
              const admSnap = await getDoc(doc(firestore, 'adminEmails', emailId));
              admRead = admSnap.exists() ? `exists:${String(admSnap.data()?.role || '')}` : 'missing';
            } catch (admErr) {
              admRead = `denied:${(admErr as { code?: string })?.code || 'err'}`;
            }
          }

          let admUidRead = 'unchecked';
          try {
            const uidAdmSnap = await getDoc(doc(firestore, 'admins', currentUser.uid));
            admUidRead = uidAdmSnap.exists() ? `exists:${String(uidAdmSnap.data()?.role || 'admin')}` : 'missing';
          } catch (uidErr) {
            admUidRead = `denied:${(uidErr as { code?: string })?.code || 'err'}`;
          }

          let devRead = 'unchecked';
          try {
            const devSnap = await getDoc(doc(firestore, 'developerProfiles', currentUser.uid));
            devRead = devSnap.exists()
              ? `exists:${String(devSnap.data()?.status || '')}`
              : 'missing';
          } catch (devErr) {
            devRead = `denied:${(devErr as { code?: string })?.code || 'err'}`;
          }

          const coverInfo = summarizeMediaField(checkedPayload.coverUrl);
          const coverRaw = typeof checkedPayload.coverUrl === 'string' ? checkedPayload.coverUrl : '';
          const coverSample =
            coverRaw && !coverRaw.startsWith('data:') && coverRaw.length <= 120
              ? coverRaw
              : coverInfo;
          const bgInfo = summarizeMediaField(checkedPayload.featuredBgUrl);
          const shotsArr = Array.isArray(checkedPayload.screenshots)
            ? (checkedPayload.screenshots as unknown[])
            : [];
          const shotsLen = shotsArr.length;
          const shotsSummary =
            shotsLen > 0
              ? shotsArr.map((s) => summarizeMediaField(s)).join('|')
              : 'none';
          const tagsList = Array.isArray(checkedPayload.tags) ? (checkedPayload.tags as string[]) : [];
          const platsList = Array.isArray(checkedPayload.platforms)
            ? (checkedPayload.platforms as string[])
            : [];
          const countriesList = Array.isArray(checkedPayload.countries)
            ? (checkedPayload.countries as string[])
            : [];
          const fileNameStr = String(checkedPayload.fileName || '');
          const nonAsciiFile = [...fileNameStr].filter((ch) => ch.charCodeAt(0) > 127).length;
          const promoStr = typeof checkedPayload.promoVideoUrl === 'string' ? checkedPayload.promoVideoUrl : '';
          const promoSpaces = /\s/.test(promoStr);
          const promoNonAscii = [...promoStr].filter((ch) => ch.charCodeAt(0) > 127).length;
          const promoPrefix = promoStr ? promoStr.slice(0, 24) : 'empty';

          throw new Error(
            `Store denied write on ${path} (code=${retryCode}, srvTs=${serverTsCode}, tokenEmail=${tokenEmail || 'none'}, verified=${String(tokenVerified)}, provider=${provider || 'none'}, admRead=${admRead}, admUid=${admUidRead}, devRead=${devRead}, mode=${attemptedCreate ? 'create' : 'update'}, doc=${getStatus}, cfg=${cfgStatus}, staff=${isStaffWrite}, ${lastPrevDiag || 'prev=none'}, extraKeys=${lastUnknownPrevKeys.join('|') || 'none'}, patch=${lastPatchKeys.join('|') || 'none'}, uidOk=${String(createPayload.ownerId === currentUser.uid)}, idOk=${String(createPayload.id === appId)}, hasDlCount=${String('downloadCount' in checkedPayload)}, status=${String(checkedPayload.status)}, featured=${String(checkedPayload.featured)}, cat=${String(checkedPayload.category)}/${String(checkedPayload.listingCategory)}, avail=${String(checkedPayload.releaseAvailability)}, cMode=${String(checkedPayload.countryMode)}:${countriesList.length}, ver=${String(checkedPayload.currentVersion)}, date=${String(checkedPayload.releaseDate)}, fSize=${String(checkedPayload.fileSize)}, bytes=${String(checkedPayload.fileSizeBytes)}, lic=${String(checkedPayload.license)}, preset=${String(checkedPayload.coverPreset)}, gradLen=${String(checkedPayload.featuredGradient || '').length}, fOrder=${String(checkedPayload.featuredOrder)}, dPrice=${String(checkedPayload.diamondPrice)}, dReward=${String(checkedPayload.downloadRewardDiamonds)}, shaLen=${String(checkedPayload.sha256 || '').length}, chgLen=${String(checkedPayload.changelog || '').length}, revLen=${String(checkedPayload.reviewNote || '').length}, minAnd=${String(checkedPayload.minAndroid)}, arch=${String(checkedPayload.apkArch)}, age=${String(checkedPayload.ageRatingSystem)}/${String(checkedPayload.ageRatingValue)}, pkg=${String(checkedPayload.packageName || 'empty')}, titleLen=${String(checkedPayload.title).length}, tagLen=${String(checkedPayload.tagline).length}, descLen=${String(checkedPayload.description).length}, authLen=${String(checkedPayload.authorName).length}, fileLen=${fileNameStr.length}, nonAsciiFile=${nonAsciiFile}, plats=${platsList.join('|')}, tags=${tagsList.length}, dl=${summarizeMediaField(checkedPayload.downloadUrl)}, promo=${summarizeMediaField(checkedPayload.promoVideoUrl)}[prefix=${promoPrefix},ws=${promoSpaces},na=${promoNonAscii}], gh=${summarizeMediaField(checkedPayload.githubRepoUrl)}, cover=${coverSample}, bg=${bgInfo}, shots=${shotsLen}:${shotsSummary}, tsClient=${new Date().toISOString()}, keys=${Object.keys(checkedPayload).length}).`
          );
        }
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCloudAppFeatured(
  appId: string,
  featured: boolean,
  featuredOrder: number,
  featuredGradient?: string
): Promise<void> {
  const firestore = requireCloudWriteSession('update featured placement');
  const path = `apps/${appId}`;
  const buildPatch = (useClientNow: boolean) => {
    const patch: Record<string, unknown> = {
      featured: Boolean(featured),
      featuredOrder: Math.max(0, Math.min(999, Math.floor(featuredOrder || 0))),
      updatedAt: writeTimestamp(useClientNow),
    };
    if (typeof featuredGradient === 'string') {
      patch.featuredGradient = featuredGradient.slice(0, 160);
    }
    return patch;
  };
  try {
    await updateDoc(doc(firestore, 'apps', appId), buildPatch(false));
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await auth?.currentUser?.getIdTokenResult(true).catch(() => null);
        await updateDoc(doc(firestore, 'apps', appId), buildPatch(true));
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudAppStudioPass(
  appId: string,
  inStudioPass: boolean,
  passExclusive?: boolean
): Promise<void> {
  const firestore = requireCloudWriteSession('update Studio Store Pass inclusion');
  const path = `apps/${appId}`;
  const buildPatch = (useClientNow: boolean) => {
    const patch: Record<string, unknown> = {
      inStudioPass: Boolean(inStudioPass || passExclusive),
      updatedAt: writeTimestamp(useClientNow),
    };
    if (typeof passExclusive === 'boolean') {
      patch.passExclusive = passExclusive;
    } else if (!inStudioPass) {
      patch.passExclusive = false;
    }
    return patch;
  };
  try {
    await updateDoc(doc(firestore, 'apps', appId), buildPatch(false));
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await auth?.currentUser?.getIdTokenResult(true).catch(() => null);
        await updateDoc(doc(firestore, 'apps', appId), buildPatch(true));
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCloudStudioPass(uid: string): Promise<string | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== uid) return null;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'rewards', 'studioPass'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return data.expiresAt ? toIsoString(data.expiresAt) : null;
  } catch {
    return null;
  }
}

export async function upsertCloudStudioPass(uid: string, expiresAtIso: string): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== uid) return;
  const parsed = new Date(expiresAtIso);
  if (Number.isNaN(parsed.getTime())) return;
  const ref = doc(db, 'users', uid, 'rewards', 'studioPass');
  try {
    await setDoc(ref, {
      userId: uid,
      expiresAt: Timestamp.fromDate(parsed),
      updatedAt: writeTimestamp(false),
    });
  } catch {
    try {
      await setDoc(ref, {
        userId: uid,
        expiresAt: Timestamp.fromDate(parsed),
        updatedAt: writeTimestamp(true),
      });
    } catch {
      // Non-fatal; local SQLite subscription state remains active
    }
  }
}

export async function updateCloudAppStatus(
  appId: string,
  status: AppStatus,
  reviewNote?: string
): Promise<void> {
  const firestore = requireCloudWriteSession('update app visibility');
  const path = `apps/${appId}`;
  const buildPatch = (useClientNow: boolean) => {
    const patch: Record<string, unknown> = { status, updatedAt: writeTimestamp(useClientNow) };
    if (typeof reviewNote === 'string') {
      patch.reviewNote = reviewNote.slice(0, 500);
    }
    return patch;
  };
  try {
    await updateDoc(doc(firestore, 'apps', appId), buildPatch(false));
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await auth?.currentUser?.getIdTokenResult(true).catch(() => null);
        await updateDoc(doc(firestore, 'apps', appId), buildPatch(true));
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudReleaseAvailability(
  appId: string,
  releaseAvailability: ReleaseAvailability
): Promise<void> {
  const firestore = requireCloudWriteSession('update app availability');
  const path = `apps/${appId}`;
  const buildPatch = (useClientNow: boolean) => ({
    releaseAvailability,
    updatedAt: writeTimestamp(useClientNow),
  });
  try {
    await updateDoc(doc(firestore, 'apps', appId), buildPatch(false));
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await auth?.currentUser?.getIdTokenResult(true).catch(() => null);
        await updateDoc(doc(firestore, 'apps', appId), buildPatch(true));
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function deleteCollectionDocsInBatches(
  colRef: ReturnType<typeof collection>,
  firestore: NonNullable<typeof db>
): Promise<void> {
  // Delete all docs in bounded chunks of 50 until empty
  for (let round = 0; round < 40; round += 1) {
    const snap = await getDocs(query(colRef, limit(50)));
    if (snap.empty) break;
    const batch = writeBatch(firestore);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    if (snap.size < 50) break;
  }
}

export async function deleteCloudApp(appId: string): Promise<void> {
  const firestore = requireCloudWriteSession('delete app');
  const cleanId = (appId || '').trim();
  if (!cleanId) return;
  const path = `apps/${cleanId}`;
  try {
    const appRef = doc(firestore, 'apps', cleanId);

    // 1. Delete all subcollections under apps/{appId}
    for (const subCol of ['releases', 'reviews', 'dailyStats'] as const) {
      try {
        await deleteCollectionDocsInBatches(collection(firestore, 'apps', cleanId, subCol), firestore);
      } catch {
        // Proceed with remaining cleanup steps even if a subcollection is empty/restricted
      }
    }

    // 2. Delete all moderation reports referencing this app
    try {
      for (let round = 0; round < 20; round += 1) {
        const repSnap = await getDocs(
          query(collection(firestore, 'reports'), where('appId', '==', cleanId), limit(50))
        );
        if (repSnap.empty) break;
        const batch = writeBatch(firestore);
        repSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        if (repSnap.size < 50) break;
      }
    } catch {
      // Non-fatal if caller is not permitted to delete reports
    }

    // 3. Remove references to this app from storeConfig/main (featured, trending, offers)
    try {
      const cloudCfg = await fetchCloudStoreConfig();
      if (cloudCfg) {
        const prevFeatured = cloudCfg.featuredIds || [];
        const nextFeatured = prevFeatured.filter((id) => id !== cleanId);
        const prevTrending = cloudCfg.trendingItems || [];
        const nextTrending = prevTrending.filter((item) => item.appId !== cleanId);
        const prevOffers = cloudCfg.offers || [];
        let offersChanged = false;
        const nextOffers = prevOffers
          .filter((offer) => {
            if (offer.appId === cleanId) {
              offersChanged = true;
              return false;
            }
            return true;
          })
          .map((offer) => {
            if (Array.isArray(offer.eligibleAppIds) && offer.eligibleAppIds.includes(cleanId)) {
              offersChanged = true;
              return {
                ...offer,
                eligibleAppIds: offer.eligibleAppIds.filter((id) => id !== cleanId),
              };
            }
            return offer;
          });

        if (
          nextFeatured.length !== prevFeatured.length ||
          nextTrending.length !== prevTrending.length ||
          offersChanged
        ) {
          await saveCloudStoreConfig({
            announcementEnabled: Boolean(cloudCfg.announcementEnabled),
            announcementText: cloudCfg.announcementText || '',
            featuredIds: nextFeatured,
            sectionOrder: cloudCfg.sectionOrder || ['featured', 'trending', 'suggested', 'apps', 'tools', 'games', 'recent'],
            categories: cloudCfg.categories || ['apps', 'tools', 'games'],
            defaultTags: cloudCfg.defaultTags || [],
            trendingItems: nextTrending,
            offers: nextOffers,
            hideDefaultCatalog: cloudCfg.hideDefaultCatalog,
            hiddenDefaultAppIds: cloudCfg.hiddenDefaultAppIds,
          });
        }
      }
    } catch {
      // Non-fatal if storeConfig/main is missing or restricted
    }

    // 4. Clean current signed-in user's bookmark & pre-registration for this app
    const uid = auth?.currentUser?.uid;
    if (uid) {
      await Promise.allSettled([
        deleteDoc(doc(firestore, 'users', uid, 'bookmarks', cleanId)),
        deleteDoc(doc(firestore, 'users', uid, 'preRegistrations', cleanId)),
      ]);
    }

    // 5. Delete parent app document if it exists
    const snap = await getDoc(appRef);
    if (snap.exists()) {
      await deleteDoc(appRef);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function getUtcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export async function incrementCloudDownloadCount(appId: string): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return;
  const safeAppId = (appId || '').trim();
  if (!safeAppId || safeAppId.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(safeAppId)) return;
  const firestore = db;
  const dateKey = getUtcDateKey();
  const appRef = doc(firestore, 'apps', safeAppId);
  const statRef = doc(firestore, 'apps', safeAppId, 'dailyStats', dateKey);

  const commitBatch = async (useClientNow: boolean): Promise<void> => {
    const ts = writeTimestamp(useClientNow);
    const batch = writeBatch(firestore);
    batch.update(appRef, {
      downloadCount: increment(1),
      updatedAt: ts,
    });
    batch.set(
      statRef,
      {
        date: dateKey,
        appId: safeAppId,
        count: increment(1),
        updatedAt: ts,
      },
      { merge: true }
    );
    await batch.commit();
  };

  try {
    await commitBatch(false);
    return;
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await auth.currentUser.getIdTokenResult(true).catch(() => null);
        await commitBatch(true);
        return;
      } catch {
        // Fallback below keeps legacy downloadCount increment working if dailyStats fails
      }
    }
  }

  try {
    await updateDoc(appRef, {
      downloadCount: increment(1),
      updatedAt: writeTimestamp(false),
    });
  } catch {
    try {
      await updateDoc(appRef, {
        downloadCount: increment(1),
        updatedAt: writeTimestamp(true),
      });
    } catch {
      // Non-critical online telemetry increment
    }
  }
}

export async function fetchCloudDailyStats(
  appId: string,
  maxDays = 30
): Promise<AppDailyStat[] | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser) return null;
  const safeAppId = (appId || '').trim();
  if (!safeAppId || safeAppId.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(safeAppId)) return null;
  try {
    const q = query(
      collection(db, 'apps', safeAppId, 'dailyStats'),
      orderBy('date', 'desc'),
      limit(Math.max(1, Math.min(90, Math.floor(maxDays))))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        date: typeof data.date === 'string' ? data.date : d.id,
        appId: typeof data.appId === 'string' ? data.appId : safeAppId,
        count: typeof data.count === 'number' ? Math.max(0, Math.floor(data.count)) : 0,
        updatedAt: data.updatedAt,
      };
    });
  } catch {
    return null;
  }
}

export async function fetchCloudReleases(appId: string): Promise<Release[] | null> {
  if (!isOnlineWithDb() || !db) return null;
  try {
    const q = query(collection(db, 'apps', appId, 'releases'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToRelease(d.data(), appId, d.id));
  } catch {
    return null;
  }
}

export async function upsertCloudRelease(release: Release): Promise<void> {
  const firestore = requireCloudWriteSession('publish release');
  const currentUser = auth!.currentUser!;
  const safeAppId = (release.appId || '').trim();
  if (!safeAppId || safeAppId.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(safeAppId)) {
    throw new Error(`Invalid app ID "${safeAppId || '(empty)'}" for release upload.`);
  }
  const safeReleaseId =
    (release.id || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || `v-${Date.now()}`;
  const path = `apps/${safeAppId}/releases/${safeReleaseId}`;
  const ref = doc(firestore, 'apps', safeAppId, 'releases', safeReleaseId);
  const validSha = FIELD_PATTERNS.sha256.test((release.sha256 || '').trim())
    ? (release.sha256 || '').trim()
    : '';
  const validVersion = FIELD_PATTERNS.version.test((release.version || '').trim())
    ? release.version.trim().slice(0, 32)
    : '1.0.0';
  const editableReleaseFields = {
    version: validVersion,
    releaseDate: /^\d{4}-\d{2}-\d{2}$/.test(release.releaseDate)
      ? release.releaseDate
      : new Date().toISOString().slice(0, 10),
    notes: (release.notes || '').slice(0, 2000),
    fileName: (release.fileName || 'app.apk').trim().slice(0, 160) || 'app.apk',
    fileSize: (release.fileSize || '0 MB').trim().slice(0, 32) || '0 MB',
    downloadUrl: isValidUrlForRules(release.downloadUrl || ''),
    sha256: validSha,
  };
  let attemptedCreate = false;
  const performWrite = async (useClientNow = false): Promise<void> => {
    let exists = false;
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
    } catch {
      exists = false;
    }
    if (exists) {
      attemptedCreate = false;
      await updateDoc(ref, editableReleaseFields);
    } else {
      attemptedCreate = true;
      await setDoc(ref, {
        id: safeReleaseId,
        appId: safeAppId,
        ...editableReleaseFields,
        ownerId: currentUser.uid,
        createdAt: writeTimestamp(useClientNow),
      });
    }
  };
  try {
    await performWrite(false);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      let tokenEmail = '';
      let tokenVerified: boolean | null = null;
      let provider = '';
      try {
        const tokenRes = await currentUser.getIdTokenResult(true);
        tokenEmail = typeof tokenRes.claims.email === 'string' ? tokenRes.claims.email : '';
        tokenVerified = tokenRes.claims.email_verified === true;
        provider = String(tokenRes.signInProvider || '');
      } catch {
        // Continue to retry
      }

      if (tokenVerified === false) {
        throw new Error(
          `Your login token email (${tokenEmail || currentUser.email || 'unknown'}) is not verified yet on the server. Open the verification link in your inbox, or sign out and back in with Google.`
        );
      }

      try {
        await performWrite(false);
        return;
      } catch {
        try {
          await performWrite(true);
          return;
        } catch (retryError) {
          const retryCode = (retryError as { code?: string })?.code || 'none';
          let parentStatus = 'unchecked';
          try {
            const parentSnap = await getDoc(doc(firestore, 'apps', safeAppId));
            parentStatus = parentSnap.exists() ? 'exists' : 'missing';
          } catch (parentErr) {
            parentStatus = `denied:${(parentErr as { code?: string })?.code || 'err'}`;
          }
          throw new Error(
            `Store denied write on ${path} (code=${retryCode}, tokenEmail=${tokenEmail || 'none'}, verified=${String(tokenVerified)}, provider=${provider || 'none'}, mode=${attemptedCreate ? 'create' : 'update'}, parent=${parentStatus}, ver=${editableReleaseFields.version}, dl=${summarizeMediaField(editableReleaseFields.downloadUrl)}).`
          );
        }
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCloudReviews(appId: string): Promise<AppReview[] | null> {
  if (!isOnlineWithDb() || !db) return null;
  try {
    const q = query(
      collection(db, 'apps', appId, 'reviews'),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToReview(d.data(), appId, d.id));
  } catch {
    return null;
  }
}

export async function upsertCloudReview(
  appId: string,
  rating: number,
  comment: string,
  userName: string,
  userPhoto: string,
  isPassSubscriber = false
): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return;
  const currentUser = auth.currentUser;
  const uid = currentUser.uid;
  const ref = doc(db, 'apps', appId, 'reviews', uid);
  const writeReview = async (useClientNow: boolean) => {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        userName: (userName || 'Member').slice(0, 100) || 'Member',
        userPhoto: isValidUrlForRules(userPhoto),
        rating: Math.max(1, Math.min(5, Math.round(rating))),
        comment: (comment || '').slice(0, 1200),
        isPassSubscriber: Boolean(isPassSubscriber),
        updatedAt: writeTimestamp(useClientNow),
      });
    } else {
      await setDoc(ref, {
        id: uid,
        appId,
        userId: uid,
        userName: (userName || 'Member').slice(0, 100) || 'Member',
        userPhoto: isValidUrlForRules(userPhoto),
        rating: Math.max(1, Math.min(5, Math.round(rating))),
        comment: (comment || '').slice(0, 1200),
        isPassSubscriber: Boolean(isPassSubscriber),
        createdAt: writeTimestamp(useClientNow),
        updatedAt: writeTimestamp(useClientNow),
      });
    }
  };
  try {
    await writeReview(false);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await currentUser.getIdTokenResult(true).catch(() => null);
        await writeReview(true);
        return;
      } catch (retryError) {
        console.warn(`Cloud review sync skipped for apps/${appId}/reviews/${uid}:`, retryError);
        return;
      }
    }
    console.warn(`Cloud review sync skipped for apps/${appId}/reviews/${uid}:`, error);
  }
}

export async function deleteCloudReview(appId: string, userId: string): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return;
  try {
    await deleteDoc(doc(db, 'apps', appId, 'reviews', userId));
  } catch (error) {
    console.warn(`Cloud review delete skipped:`, error);
  }
}

export async function fetchCloudBookmarks(uid: string): Promise<UserBookmark[] | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== uid) return null;
  try {
    const q = query(collection(db, 'users', uid, 'bookmarks'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        appId: typeof data.appId === 'string' ? data.appId : d.id,
        appTitle: typeof data.appTitle === 'string' ? data.appTitle : d.id,
        category: (data.category === 'games' || data.category === 'tools'
          ? data.category
          : 'apps') as AppCategory,
        version: typeof data.version === 'string' ? data.version : '1.0.0',
        userId: typeof data.userId === 'string' ? data.userId : uid,
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch {
    return null;
  }
}

export async function syncCloudBookmark(
  app: StoreApp,
  uid: string,
  remove: boolean
): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== uid) return;
  const currentUser = auth.currentUser;
  const ref = doc(db, 'users', uid, 'bookmarks', app.id);
  const writeBookmark = async (useClientNow: boolean) => {
    if (remove) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        appId: app.id,
        appTitle: (app.title || app.id).slice(0, 80),
        category: app.category === 'games' || app.category === 'tools' ? app.category : 'apps',
        version: (app.currentVersion || '1.0.0').slice(0, 32),
        userId: uid,
        createdAt: writeTimestamp(useClientNow),
      });
    }
  };
  try {
    await writeBookmark(false);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await currentUser.getIdTokenResult(true).catch(() => null);
        await writeBookmark(true);
        return;
      } catch (retryError) {
        console.warn('Cloud bookmark sync skipped:', retryError);
        return;
      }
    }
    console.warn('Cloud bookmark sync skipped:', error);
  }
}

/** Check Firestore staff allowlist (`adminEmails` / `admins`) for signed-in verified Google users. */
export async function fetchCloudStaffRole(uid: string, email: string): Promise<StaffRole | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return null;
  const cleanEmail = email.trim().toLowerCase();
  if (isSupremeOwnerIdentity(uid, cleanEmail)) return 'admin';
  try {
    if (cleanEmail) {
      const emailSnap = await getDoc(doc(db, 'adminEmails', cleanEmail));
      if (emailSnap.exists()) {
        const r = emailSnap.data()?.role;
        return r === 'admin' ? 'admin' : r === 'developer' ? 'developer' : 'moderator';
      }
    }
    const uidSnap = await getDoc(doc(db, 'admins', uid));
    if (uidSnap.exists()) {
      const r = uidSnap.data()?.role;
      return r === 'moderator' ? 'moderator' : r === 'developer' ? 'developer' : 'admin';
    }
  } catch {
    // Non-staff users get permission denied reading other roles cleanly
  }
  return null;
}

export async function syncCloudStaffEmail(
  email: string,
  role: StaffRole,
  addedByEmail: string
): Promise<void> {
  const firestore = requireCloudWriteSession('manage staff allowlist');
  const currentUser = auth!.currentUser!;
  const cleanEmail = email.trim().toLowerCase();
  const path = `adminEmails/${cleanEmail}`;
  const ref = doc(firestore, 'adminEmails', cleanEmail);
  const writeStaffDoc = async (useClientNow: boolean) => {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, { role });
    } else {
      await setDoc(ref, {
        email: cleanEmail,
        role,
        addedBy: currentUser.uid,
        addedByEmail: (addedByEmail || currentUser.email || '').slice(0, 200),
        createdAt: writeTimestamp(useClientNow),
      });
    }
  };
  try {
    await writeStaffDoc(false);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await currentUser.getIdTokenResult(true).catch(() => null);
        await writeStaffDoc(true);
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.WRITE, path);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCloudAdminEmails(): Promise<AdminEmailRecord[] | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return null;
  try {
    const snap = await getDocs(query(collection(db, 'adminEmails'), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        email: String(data.email || d.id),
        role: data.role === 'admin' ? 'admin' : data.role === 'developer' ? 'developer' : 'moderator',
        addedBy: String(data.addedBy || ''),
        addedByEmail: String(data.addedByEmail || ''),
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch {
    return null;
  }
}

export async function deleteCloudAdminEmail(email: string): Promise<void> {
  const firestore = requireCloudWriteSession('remove staff member');
  const cleanEmail = email.trim().toLowerCase();
  try {
    await deleteDoc(doc(firestore, 'adminEmails', cleanEmail));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `adminEmails/${cleanEmail}`);
  }
}

export async function fetchCloudAdmins(): Promise<AdminRecord[] | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return null;
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        email: String(data.email || ''),
        role: data.role === 'moderator' ? 'moderator' : data.role === 'developer' ? 'developer' : 'admin',
        addedBy: String(data.addedBy || ''),
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch {
    return null;
  }
}

export async function syncCloudAdminUid(
  uid: string,
  email: string,
  role: StaffRole
): Promise<void> {
  const firestore = requireCloudWriteSession('manage staff UID allowlist');
  const currentUser = auth!.currentUser!;
  const cleanUid = uid.trim();
  const cleanEmail = email.trim().toLowerCase().slice(0, 200);
  const path = `admins/${cleanUid}`;
  const ref = doc(firestore, 'admins', cleanUid);
  const writeDoc = async (useClientNow: boolean) => {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        email: cleanEmail,
        role,
      });
    } else {
      await setDoc(ref, {
        uid: cleanUid,
        email: cleanEmail,
        role,
        addedBy: currentUser.uid,
        createdAt: writeTimestamp(useClientNow),
      });
    }
  };
  try {
    await writeDoc(false);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      await currentUser.getIdTokenResult(true).catch(() => null);
      await writeDoc(true);
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudAdminUid(uid: string): Promise<void> {
  const firestore = requireCloudWriteSession('remove staff UID');
  const cleanUid = uid.trim();
  try {
    await deleteDoc(doc(firestore, 'admins', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${cleanUid}`);
  }
}

const bootstrappedOwners = new Set<string>();

/**
 * Deletes every non-owner document in /adminEmails and /admins and ensures
 * the Supreme Owner accounts exist with full 'admin' role.
 */
export async function purgeNonOwnerAdminsInCloud(): Promise<{
  deletedEmails: number;
  deletedUids: number;
}> {
  const firestore = requireCloudWriteSession('purge non-owner admins');
  const currentUser = auth!.currentUser!;
  const cleanCurrentEmail = (currentUser.email || '').trim().toLowerCase();
  let deletedEmails = 0;
  let deletedUids = 0;

  const emailSnap = await getDocs(query(collection(firestore, 'adminEmails'), limit(100)));
  for (const d of emailSnap.docs) {
    const idLower = d.id.trim().toLowerCase();
    const docEmailLower = String(d.data()?.email || d.id).trim().toLowerCase();
    if (!isBootstrapOwnerEmail(idLower) && !isBootstrapOwnerEmail(docEmailLower)) {
      await deleteDoc(d.ref);
      deletedEmails += 1;
    }
  }

  const uidSnap = await getDocs(query(collection(firestore, 'admins'), limit(100)));
  for (const d of uidSnap.docs) {
    const docEmailLower = String(d.data()?.email || '').trim().toLowerCase();
    const isProtectedUid =
      d.id === BOOTSTRAP_OWNER_UID ||
      (isSupremeOwnerIdentity(currentUser.uid, cleanCurrentEmail) && d.id === currentUser.uid);
    if (!isProtectedUid && !isBootstrapOwnerEmail(docEmailLower)) {
      await deleteDoc(d.ref);
      deletedUids += 1;
    }
  }

  for (const ownerEmail of BOOTSTRAP_OWNER_EMAILS) {
    await setDoc(doc(firestore, 'adminEmails', ownerEmail), {
      email: ownerEmail,
      role: 'admin',
      addedBy: currentUser.uid,
      addedByEmail: cleanCurrentEmail || ownerEmail,
      createdAt: serverTimestamp(),
    });
  }

  if (isSupremeOwnerIdentity(currentUser.uid, cleanCurrentEmail)) {
    await setDoc(doc(firestore, 'admins', currentUser.uid), {
      uid: currentUser.uid,
      email: cleanCurrentEmail || BOOTSTRAP_ADMIN_EMAIL.toLowerCase(),
      role: 'admin',
      addedBy: currentUser.uid,
      createdAt: serverTimestamp(),
    });
  }

  return { deletedEmails, deletedUids };
}

/**
 * Automatically ensures the Supreme Owners' /admins/{uid}, /adminEmails/{email},
 * /system/schema, and initial /storeConfig/main exist in Firestore, and cleans
 * out any legacy non-owner admin records.
 */
export async function bootstrapOwnerCloudDatabase(user: StoreUser): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return;
  const cleanEmail = (user.email || '').trim().toLowerCase();
  if (!isSupremeOwnerIdentity(user.uid, cleanEmail)) return;
  const bootstrapKey = `v2:${user.uid}`;
  if (bootstrappedOwners.has(bootstrapKey)) return;
  bootstrappedOwners.add(bootstrapKey);

  const firestore = db;
  try {
    const [uidSnap, cfgSnap, sysSnap, emailListSnap, adminUidListSnap] = await Promise.all([
      getDoc(doc(firestore, 'admins', user.uid)),
      getDoc(doc(firestore, 'storeConfig', 'main')),
      getDoc(doc(firestore, 'system', 'schema')),
      getDocs(query(collection(firestore, 'adminEmails'), limit(100))),
      getDocs(query(collection(firestore, 'admins'), limit(100))),
    ]);

    const writes: Promise<unknown>[] = [];

    // Purge non-owner entries from /adminEmails
    const existingOwnerEmailDocs = new Map<string, DocumentData>();
    for (const d of emailListSnap.docs) {
      const idLower = d.id.trim().toLowerCase();
      const docEmailLower = String(d.data()?.email || d.id).trim().toLowerCase();
      if (!isBootstrapOwnerEmail(idLower) && !isBootstrapOwnerEmail(docEmailLower)) {
        writes.push(deleteDoc(d.ref));
      } else {
        existingOwnerEmailDocs.set(idLower, d.data());
      }
    }

    // Purge non-owner entries from /admins
    for (const d of adminUidListSnap.docs) {
      const docEmailLower = String(d.data()?.email || '').trim().toLowerCase();
      const isProtectedUid = d.id === BOOTSTRAP_OWNER_UID || d.id === user.uid;
      if (!isProtectedUid && !isBootstrapOwnerEmail(docEmailLower)) {
        writes.push(deleteDoc(d.ref));
      } else if (d.data()?.role !== 'admin') {
        writes.push(
          setDoc(d.ref, {
            uid: d.id,
            email: docEmailLower || BOOTSTRAP_ADMIN_EMAIL.toLowerCase(),
            role: 'admin',
            addedBy: user.uid,
            createdAt: d.data()?.createdAt || serverTimestamp(),
          })
        );
      }
    }

    if (!uidSnap.exists() || uidSnap.data()?.role !== 'admin') {
      writes.push(
        setDoc(doc(firestore, 'admins', user.uid), {
          uid: user.uid,
          email: cleanEmail || BOOTSTRAP_ADMIN_EMAIL.toLowerCase(),
          role: 'admin',
          addedBy: user.uid,
          createdAt: uidSnap.exists() && uidSnap.data()?.createdAt ? uidSnap.data().createdAt : serverTimestamp(),
        })
      );
    }

    for (const ownerEmail of BOOTSTRAP_OWNER_EMAILS) {
      const existingData = existingOwnerEmailDocs.get(ownerEmail);
      if (!existingData || existingData.role !== 'admin') {
        writes.push(
          setDoc(doc(firestore, 'adminEmails', ownerEmail), {
            email: ownerEmail,
            role: 'admin',
            addedBy: user.uid,
            addedByEmail: cleanEmail || ownerEmail,
            createdAt: existingData?.createdAt || serverTimestamp(),
          })
        );
      }
    }

    if (!sysSnap.exists()) {
      writes.push(
        setDoc(doc(firestore, 'system', 'schema'), {
          schemaVersion: 3,
          rebuiltAt: serverTimestamp(),
          rebuiltBy: user.uid,
        })
      );
    }
    if (!cfgSnap.exists()) {
      writes.push(saveCloudStoreConfig(DEFAULT_STORE_CONFIG));
    }
    if (writes.length > 0) {
      await Promise.allSettled(writes);
    }
  } catch (err) {
    bootstrappedOwners.delete(bootstrapKey);
    console.warn('Owner cloud bootstrap deferred:', err);
  }
}

export async function fetchCloudDeveloperProfile(uid: string): Promise<DeveloperProfile | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return null;
  try {
    const snap = await getDoc(doc(db, 'developerProfiles', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid || uid),
      email: String(d.email || ''),
      displayName: String(d.displayName || ''),
      studioName: String(d.studioName || ''),
      contactEmail: String(d.contactEmail || ''),
      website: String(d.website || ''),
      bio: String(d.bio || ''),
      status: (d.status || 'pending') as DeveloperStatus,
      adminNote: String(d.adminNote || ''),
      reviewedBy: String(d.reviewedBy || ''),
      createdAt: toIsoString(d.createdAt),
      updatedAt: toIsoString(d.updatedAt),
    };
  } catch {
    return null;
  }
}

export async function fetchCloudAllDeveloperProfiles(): Promise<DeveloperProfile[] | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return null;
  try {
    const snap = await getDocs(query(collection(db, 'developerProfiles'), limit(100)));
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        uid: String(d.uid || docSnap.id),
        email: String(d.email || ''),
        displayName: String(d.displayName || ''),
        studioName: String(d.studioName || ''),
        contactEmail: String(d.contactEmail || ''),
        website: String(d.website || ''),
        bio: String(d.bio || ''),
        status: (d.status || 'pending') as DeveloperStatus,
        adminNote: String(d.adminNote || ''),
        reviewedBy: String(d.reviewedBy || ''),
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
      };
    });
  } catch {
    return null;
  }
}

export async function syncCloudDeveloperProfile(input: {
  displayName: string;
  studioName: string;
  contactEmail: string;
  website: string;
  bio: string;
}): Promise<void> {
  const firestore = requireCloudWriteSession('submit developer profile');
  const currentUser = auth!.currentUser!;
  const ref = doc(firestore, 'developerProfiles', currentUser.uid);
  const path = `developerProfiles/${currentUser.uid}`;
  const writeProfile = async (useClientNow: boolean) => {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: currentUser.uid,
        email: (currentUser.email || input.contactEmail).trim().slice(0, 200),
        displayName: (input.displayName || 'Developer').trim().slice(0, 100) || 'Developer',
        studioName: (input.studioName || 'Studio').trim().slice(0, 80) || 'Studio',
        contactEmail: input.contactEmail.trim().slice(0, 200),
        website: isValidUrlForRules(input.website),
        bio: input.bio.trim().slice(0, 800),
        status: 'pending',
        adminNote: '',
        reviewedBy: '',
        createdAt: writeTimestamp(useClientNow),
        updatedAt: writeTimestamp(useClientNow),
      });
    } else {
      const existingStatus = String(snap.data()?.status || 'pending');
      const patch: Record<string, unknown> = {
        displayName: (input.displayName || 'Developer').trim().slice(0, 100) || 'Developer',
        studioName: (input.studioName || 'Studio').trim().slice(0, 80) || 'Studio',
        contactEmail: input.contactEmail.trim().slice(0, 200),
        website: isValidUrlForRules(input.website),
        bio: input.bio.trim().slice(0, 800),
        updatedAt: writeTimestamp(useClientNow),
      };
      if (existingStatus === 'rejected') {
        patch.status = 'pending';
      }
      await updateDoc(ref, patch);
    }
  };
  try {
    await writeProfile(false);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await currentUser.getIdTokenResult(true).catch(() => null);
        await writeProfile(true);
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.WRITE, path);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function reviewCloudDeveloperProfile(
  uid: string,
  status: DeveloperStatus,
  adminNote: string
): Promise<void> {
  const firestore = requireCloudWriteSession('review developer profile');
  const currentUser = auth!.currentUser!;
  const path = `developerProfiles/${uid}`;
  const writeReview = (useClientNow: boolean) =>
    updateDoc(doc(firestore, 'developerProfiles', uid), {
      status,
      adminNote: adminNote.trim().slice(0, 500),
      reviewedBy: currentUser.uid,
      updatedAt: writeTimestamp(useClientNow),
    });
  try {
    await writeReview(false);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await currentUser.getIdTokenResult(true).catch(() => null);
        await writeReview(true);
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitCloudReport(
  reportId: string,
  app: StoreApp,
  reason: ReportReason,
  details: string
): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return;
  const currentUser = auth.currentUser;
  const ref = doc(db, 'reports', reportId);
  const writeReport = (useClientNow: boolean) =>
    setDoc(ref, {
      id: reportId,
      appId: app.id,
      appTitle: (app.title || app.id).slice(0, 80),
      appOwnerId: (app.ownerId || 'studio-store-seed').slice(0, 128),
      reporterId: currentUser.uid,
      reporterEmail: (currentUser.email || '').slice(0, 200),
      reason,
      details: details.trim().slice(0, 1000),
      status: 'open',
      resolutionNote: '',
      reviewedBy: '',
      createdAt: writeTimestamp(useClientNow),
      updatedAt: writeTimestamp(useClientNow),
    });
  try {
    await writeReport(false);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await currentUser.getIdTokenResult(true).catch(() => null);
        await writeReport(true);
        return;
      } catch (retryError) {
        console.warn('Cloud report submission skipped:', retryError);
        return;
      }
    }
    console.warn('Cloud report submission skipped:', error);
  }
}

export async function fetchCloudReports(): Promise<AppReport[] | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return null;
  try {
    const snap = await getDocs(query(collection(db, 'reports'), limit(100)));
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id || docSnap.id),
        appId: String(d.appId || ''),
        appTitle: String(d.appTitle || ''),
        appOwnerId: String(d.appOwnerId || ''),
        reporterId: String(d.reporterId || ''),
        reporterEmail: String(d.reporterEmail || ''),
        reason: (d.reason || 'other') as ReportReason,
        details: String(d.details || ''),
        status: (d.status || 'open') as ReportStatus,
        resolutionNote: String(d.resolutionNote || ''),
        reviewedBy: String(d.reviewedBy || ''),
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
      };
    });
  } catch {
    return null;
  }
}

export async function resolveCloudReport(
  reportId: string,
  status: ReportStatus,
  resolutionNote: string
): Promise<void> {
  const firestore = requireCloudWriteSession('resolve moderation report');
  const currentUser = auth!.currentUser!;
  const path = `reports/${reportId}`;
  const writeResolution = (useClientNow: boolean) =>
    updateDoc(doc(firestore, 'reports', reportId), {
      status,
      resolutionNote: resolutionNote.trim().slice(0, 500),
      reviewedBy: currentUser.uid,
      updatedAt: writeTimestamp(useClientNow),
    });
  try {
    await writeResolution(false);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await currentUser.getIdTokenResult(true).catch(() => null);
        await writeResolution(true);
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------
// Cloud Diamonds, Studio Pass, Unlocked Apps, Offers & Pre-Registrations
// ---------------------------------------------------------
function sanitizeClaimVersion(raw: string): string {
  const trimmed = (raw || '').trim().slice(0, 32);
  if (trimmed && FIELD_PATTERNS.version.test(trimmed)) return trimmed;
  const cleaned = trimmed.replace(/[^0-9a-zA-Z._+-]/g, '-').slice(0, 32);
  return cleaned || '1.0.0';
}

export async function fetchCloudUserDiamonds(uid: string): Promise<{
  summary: DiamondSummary | null;
  claims: DiamondClaim[];
} | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== uid) return null;
  try {
    const sumRef = doc(db, 'users', uid, 'rewards', 'summary');
    const claimsQ = query(
      collection(db, 'users', uid, 'diamondClaims'),
      orderBy('claimedAt', 'desc'),
      limit(80)
    );
    const [sumSnap, claimsSnap] = await Promise.all([getDoc(sumRef), getDocs(claimsQ)]);
    const summary: DiamondSummary | null = sumSnap.exists()
      ? {
          userId: String(sumSnap.data().userId || uid),
          diamonds: Math.max(0, Math.floor(Number(sumSnap.data().diamonds || 0))),
          totalEarned: Math.max(0, Math.floor(Number(sumSnap.data().totalEarned || 0))),
          downloadsRewarded: Math.max(0, Math.floor(Number(sumSnap.data().downloadsRewarded || 0))),
          lastClaimId: String(sumSnap.data().lastClaimId || ''),
          createdAt: toIsoString(sumSnap.data().createdAt),
          updatedAt: toIsoString(sumSnap.data().updatedAt),
        }
      : null;

    const claims: DiamondClaim[] = claimsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        userId: String(data.userId || uid),
        appId: String(data.appId || ''),
        appTitle: String(data.appTitle || ''),
        version: String(data.version || ''),
        amount: Math.floor(Number(data.amount || 0)),
        claimedAt: toIsoString(data.claimedAt),
      };
    });

    return { summary, claims };
  } catch (err) {
    console.warn('Cloud diamonds fetch skipped:', err);
    return null;
  }
}

export async function commitCloudDiamondMutation(params: {
  uid: string;
  claimId: string;
  appId: string;
  appTitle: string;
  version: string;
  amount: number;
  countAsRewarded?: boolean;
  unlockApp?: { appId: string; diamondPrice: number };
  extendPassDays?: number;
}): Promise<{
  synced: boolean;
  diamonds?: number;
  totalEarned?: number;
  downloadsRewarded?: number;
  expiresAt?: string;
  alreadyClaimed?: boolean;
  insufficient?: boolean;
}> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== params.uid) {
    return { synced: false };
  }
  const firestore = db;
  const uid = params.uid;
  const cleanClaimId = params.claimId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  const cleanAppId = params.appId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);
  const cleanTitle = (params.appTitle || 'Diamond Reward').trim().slice(0, 80) || 'Diamond Reward';
  const cleanVersion = sanitizeClaimVersion(params.version);
  const delta = Math.floor(params.amount);

  const sumRef = doc(firestore, 'users', uid, 'rewards', 'summary');
  const claimRef = doc(firestore, 'users', uid, 'diamondClaims', cleanClaimId);
  const passRef = doc(firestore, 'users', uid, 'rewards', 'studioPass');

  const attemptCommit = async (useClientNow: boolean) => {
    const [sumSnap, existingClaimSnap, passSnap] = await Promise.all([
      getDoc(sumRef),
      getDoc(claimRef),
      params.extendPassDays ? getDoc(passRef) : Promise.resolve(null),
    ]);

    if (existingClaimSnap.exists()) {
      const existingData = sumSnap.exists() ? sumSnap.data() : null;
      return {
        synced: true,
        alreadyClaimed: true,
        diamonds: Math.max(0, Math.floor(Number(existingData?.diamonds || 0))),
        totalEarned: Math.max(0, Math.floor(Number(existingData?.totalEarned || 0))),
        downloadsRewarded: Math.max(0, Math.floor(Number(existingData?.downloadsRewarded || 0))),
      };
    }

    const prevDiamonds = sumSnap.exists() ? Math.max(0, Math.floor(Number(sumSnap.data().diamonds || 0))) : 0;
    const prevTotal = sumSnap.exists() ? Math.max(0, Math.floor(Number(sumSnap.data().totalEarned || 0))) : 0;
    const prevCount = sumSnap.exists() ? Math.max(0, Math.floor(Number(sumSnap.data().downloadsRewarded || 0))) : 0;

    if ((!sumSnap.exists() && delta <= 0) || prevDiamonds + delta < 0) {
      return {
        synced: false,
        insufficient: true,
        diamonds: prevDiamonds,
        totalEarned: prevTotal,
        downloadsRewarded: prevCount,
      };
    }

    const nextDiamonds = prevDiamonds + delta;
    const nextTotal = prevTotal + (delta > 0 ? delta : 0);
    const nextCount = prevCount + (params.countAsRewarded ? 1 : 0);
    const ts = writeTimestamp(useClientNow);

    const batch = writeBatch(firestore);
    batch.set(claimRef, {
      id: cleanClaimId,
      userId: uid,
      appId: cleanAppId,
      appTitle: cleanTitle,
      version: cleanVersion,
      amount: delta,
      claimedAt: ts,
    });

    if (sumSnap.exists()) {
      batch.update(sumRef, {
        diamonds: nextDiamonds,
        totalEarned: nextTotal,
        downloadsRewarded: nextCount,
        lastClaimId: cleanClaimId,
        updatedAt: ts,
      });
    } else {
      batch.set(sumRef, {
        userId: uid,
        diamonds: nextDiamonds,
        totalEarned: nextTotal,
        downloadsRewarded: nextCount,
        lastClaimId: cleanClaimId,
        createdAt: ts,
        updatedAt: ts,
      });
    }

    if (params.unlockApp) {
      const unlockRef = doc(firestore, 'users', uid, 'unlockedApps', params.unlockApp.appId);
      batch.set(unlockRef, {
        appId: params.unlockApp.appId,
        userId: uid,
        diamondPrice: Math.max(1, Math.floor(params.unlockApp.diamondPrice)),
        unlockedAt: ts,
      });
    }

    let nextExpiresIso: string | undefined;
    if (params.extendPassDays) {
      const nowMs = Date.now();
      const maxAllowedMs = nowMs + 365 * 86_400_000;
      let baseMs = nowMs;
      if (passSnap && passSnap.exists() && passSnap.data().expiresAt) {
        const existingIso = toIsoString(passSnap.data().expiresAt);
        const existingMs = new Date(existingIso).getTime();
        if (Number.isFinite(existingMs) && existingMs > nowMs) {
          baseMs = existingMs;
        }
      }
      const nextMs = Math.min(
        maxAllowedMs,
        baseMs + Math.max(1, params.extendPassDays || STUDIO_PASS_DURATION_DAYS) * 86_400_000
      );
      nextExpiresIso = new Date(nextMs).toISOString();
      const expTs = Timestamp.fromDate(new Date(nextMs));
      if (passSnap && passSnap.exists()) {
        batch.update(passRef, {
          expiresAt: expTs,
          updatedAt: ts,
        });
      } else {
        batch.set(passRef, {
          userId: uid,
          expiresAt: expTs,
          updatedAt: ts,
        });
      }
    }

    await batch.commit();
    return {
      synced: true,
      diamonds: nextDiamonds,
      totalEarned: nextTotal,
      downloadsRewarded: nextCount,
      expiresAt: nextExpiresIso,
    };
  };

  try {
    return await attemptCommit(false);
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      try {
        await auth.currentUser.getIdTokenResult(true).catch(() => null);
        return await attemptCommit(true);
      } catch (retryErr) {
        console.warn('Cloud diamond mutation skipped:', retryErr);
        return { synced: false };
      }
    }
    console.warn('Cloud diamond mutation error:', err);
    return { synced: false };
  }
}

export async function fetchCloudUnlockedApps(uid: string): Promise<string[] | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== uid) return null;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'unlockedApps'), limit(100)));
    return snap.docs.map((d) => String(d.data().appId || d.id)).filter(Boolean);
  } catch {
    return null;
  }
}

export async function fetchCloudUserOfferStates(
  uid: string
): Promise<Record<string, UserOfferState> | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== uid) return null;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'offerStates'), limit(50)));
    const out: Record<string, UserOfferState> = {};
    for (const d of snap.docs) {
      const data = d.data();
      const id = String(data.offerId || d.id);
      if (!id) continue;
      out[id] = {
        offerId: id,
        saved: Boolean(data.saved),
        read: Boolean(data.read),
        dismissed: Boolean(data.dismissed),
        updatedAt: toIsoString(data.updatedAt),
      };
    }
    return out;
  } catch {
    return null;
  }
}

export async function syncCloudUserOfferState(
  uid: string,
  state: UserOfferState
): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== uid) return;
  const offerId = state.offerId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
  if (!offerId) return;
  const ref = doc(db, 'users', uid, 'offerStates', offerId);
  const runWrite = async (useClientNow: boolean) => {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        saved: Boolean(state.saved),
        read: Boolean(state.read),
        dismissed: Boolean(state.dismissed),
        updatedAt: writeTimestamp(useClientNow),
      });
    } else {
      await setDoc(ref, {
        offerId,
        userId: uid,
        saved: Boolean(state.saved),
        read: Boolean(state.read),
        dismissed: Boolean(state.dismissed),
        updatedAt: writeTimestamp(useClientNow),
      });
    }
  };
  try {
    await runWrite(false);
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      try {
        await auth.currentUser.getIdTokenResult(true).catch(() => null);
        await runWrite(true);
      } catch {
        // Non-fatal offer state sync
      }
    }
  }
}

export async function fetchCloudPreRegistrations(
  uid: string
): Promise<PreRegistration[] | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== uid) return null;
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'preRegistrations'), limit(100))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        appId: String(data.appId || d.id),
        appTitle: String(data.appTitle || d.id),
        packageName: String(data.packageName || ''),
        userId: String(data.userId || uid),
        createdAt: toIsoString(data.createdAt),
        autoTriggeredAt:
          typeof data.autoTriggeredAt === 'string' ? data.autoTriggeredAt : undefined,
        notified: Boolean(data.notified),
      };
    });
  } catch {
    return null;
  }
}

export async function syncCloudPreRegistration(
  uid: string,
  reg: PreRegistration
): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== uid) return;
  const appId = reg.appId.trim();
  if (!appId || !/^[a-zA-Z0-9_-]{1,80}$/.test(appId)) return;
  const rawPkg = (reg.packageName || '').trim();
  const safePkg =
    rawPkg && rawPkg.length <= 120 && /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(rawPkg)
      ? rawPkg
      : '';
  const ref = doc(db, 'users', uid, 'preRegistrations', appId);
  const runWrite = async (useClientNow: boolean) => {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        appTitle: (reg.appTitle || appId).slice(0, 80),
        packageName: safePkg,
        autoTriggeredAt: String(reg.autoTriggeredAt || '').slice(0, 48),
        notified: Boolean(reg.notified),
      });
    } else {
      await setDoc(ref, {
        appId,
        appTitle: (reg.appTitle || appId).slice(0, 80),
        packageName: safePkg,
        userId: uid,
        createdAt: writeTimestamp(useClientNow),
        autoTriggeredAt: String(reg.autoTriggeredAt || '').slice(0, 48),
        notified: Boolean(reg.notified),
      });
    }
  };
  try {
    await runWrite(false);
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      try {
        await auth.currentUser.getIdTokenResult(true).catch(() => null);
        await runWrite(true);
      } catch {
        // Non-fatal pre-registration sync
      }
    }
  }
}

export async function deleteCloudPreRegistration(uid: string, appId: string): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== uid) return;
  try {
    await deleteDoc(doc(db, 'users', uid, 'preRegistrations', appId));
  } catch {
    // Non-fatal
  }
}

export async function syncCloudUserPrivateProfile(user: StoreUser): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== user.uid) return;
  const firestore = db;
  const ref = doc(firestore, 'users', user.uid, 'private', 'profile');
  const dirRef = doc(firestore, 'users', user.uid);
  const cleanEmail = (user.email || '').trim().toLowerCase().slice(0, 200);
  if (!cleanEmail) return;
  const cleanName = (user.displayName || '').trim().slice(0, 100);
  const cleanPhoto = isValidUrlForRules(user.photoURL || '');

  const upsertProfileDoc = async (docRef: typeof ref, useClientNow: boolean) => {
    const snap = await getDoc(docRef);
    const ts = writeTimestamp(useClientNow);
    if (snap.exists()) {
      await updateDoc(docRef, {
        email: cleanEmail,
        displayName: cleanName,
        photoURL: cleanPhoto,
        updatedAt: ts,
      });
    } else {
      await setDoc(docRef, {
        uid: user.uid,
        email: cleanEmail,
        displayName: cleanName,
        photoURL: cleanPhoto,
        createdAt: ts,
        updatedAt: ts,
      });
    }
  };

  const runWrite = async (useClientNow: boolean) => {
    await Promise.all([
      upsertProfileDoc(ref, useClientNow),
      upsertProfileDoc(dirRef, useClientNow).catch(() => {}),
    ]);
  };
  try {
    await runWrite(false);
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      await auth.currentUser.getIdTokenResult(true).catch(() => null);
      await runWrite(true).catch(() => {});
    }
  }
}

export async function fetchCloudRegisteredUsers(): Promise<RegisteredUserRecord[] | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return null;
  const firestore = db;
  const byKey = new Map<string, RegisteredUserRecord>();
  let anySucceeded = false;

  const mergeEntry = (raw: DocumentData, fallbackUid: string) => {
    const uid = String(raw.uid || fallbackUid || '').trim();
    const email = String(raw.email || '').trim().toLowerCase();
    if (!uid && !email) return;
    const key = uid || email;
    const displayName = String(raw.displayName || '').trim();
    const photoURL = String(raw.photoURL || '').trim();
    const createdAt = toIsoString(raw.createdAt);
    const updatedAt = toIsoString(raw.updatedAt);

    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, {
        uid: uid || key,
        email,
        displayName: displayName || (email ? email.split('@')[0] : 'Store Member'),
        photoURL,
        createdAt,
        updatedAt,
        source: 'cloud',
      });
      return;
    }

    byKey.set(key, {
      uid: prev.uid || uid,
      email: prev.email || email,
      displayName: displayName || prev.displayName,
      photoURL: photoURL || prev.photoURL,
      createdAt: createdAt < prev.createdAt ? createdAt : prev.createdAt,
      updatedAt: updatedAt > prev.updatedAt ? updatedAt : prev.updatedAt,
      source: 'cloud',
    });
  };

  try {
    const usersSnap = await getDocs(query(collection(firestore, 'users'), limit(500)));
    anySucceeded = true;
    for (const d of usersSnap.docs) {
      mergeEntry(d.data(), d.id);
    }
  } catch {
    // Rules may not be deployed yet or caller may rely on collectionGroup fallback
  }

  try {
    const profilesSnap = await getDocs(query(collectionGroup(firestore, 'private'), limit(500)));
    anySucceeded = true;
    for (const d of profilesSnap.docs) {
      if (d.id !== 'profile') continue;
      const parentUid = d.ref.parent.parent?.id || '';
      mergeEntry(d.data(), parentUid);
    }
  } catch {
    // Non-fatal fallback
  }

  if (!anySucceeded) return null;
  return Array.from(byKey.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function fetchCloudUserDownloads(uid: string): Promise<UserDownload[] | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== uid) return null;
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'downloads'), orderBy('downloadedAt', 'desc'), limit(80))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        appId: String(data.appId || ''),
        appTitle: String(data.appTitle || ''),
        version: String(data.version || '1.0.0'),
        category: (data.category === 'tools' || data.category === 'games' ? data.category : 'apps') as AppCategory,
        userId: String(data.userId || uid),
        downloadedAt: toIsoString(data.downloadedAt),
      };
    });
  } catch {
    return null;
  }
}

export async function syncCloudUserDownload(
  uid: string,
  dl: UserDownload
): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser || auth.currentUser.uid !== uid) return;
  const safeId = (dl.id || '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  const safeAppId = (dl.appId || '').trim().slice(0, 80);
  if (!safeId || !safeAppId || !/^[a-zA-Z0-9_-]+$/.test(safeAppId)) return;
  const ref = doc(db, 'users', uid, 'downloads', safeId);
  const runWrite = (useClientNow: boolean) =>
    setDoc(ref, {
      id: safeId,
      appId: safeAppId,
      appTitle: (dl.appTitle || safeAppId).slice(0, 80),
      version: (dl.version || '1.0.0').slice(0, 32),
      category: dl.category === 'tools' || dl.category === 'games' ? dl.category : 'apps',
      userId: uid,
      downloadedAt: writeTimestamp(useClientNow),
    });
  try {
    await runWrite(false);
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      await auth.currentUser.getIdTokenResult(true).catch(() => null);
      await runWrite(true).catch(() => {});
    }
  }
}

/**
 * Tears down and cleanly rebuilds the entire Cloud Firestore structure:
 * - Optionally purges all apps (+ releases/reviews/dailyStats), reports, and user cache
 * - Resets /storeConfig/main to a clean default storefront config
 * - Re-seeds /admins/{uid}, /adminEmails/{email}, and /system/schema (v2)
 */
export async function destroyAndRebuildCloudDatabase(options?: {
  purgeCatalog?: boolean;
}): Promise<{ deletedApps: number; deletedReports: number }> {
  const firestore = requireCloudWriteSession('destroy and rebuild the cloud database');
  const currentUser = auth!.currentUser!;
  const cleanEmail = (currentUser.email || '').trim().toLowerCase();

  let deletedApps = 0;
  let deletedReports = 0;

  if (options?.purgeCatalog) {
    for (let round = 0; round < 20; round += 1) {
      const appSnap = await getDocs(query(collection(firestore, 'apps'), limit(50)));
      if (appSnap.empty) break;
      for (const appDoc of appSnap.docs) {
        await deleteCloudApp(appDoc.id);
        deletedApps += 1;
      }
      if (appSnap.size < 50) break;
    }

    for (let round = 0; round < 20; round += 1) {
      const repSnap = await getDocs(query(collection(firestore, 'reports'), limit(50)));
      if (repSnap.empty) break;
      const batch = writeBatch(firestore);
      repSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      deletedReports += repSnap.size;
      if (repSnap.size < 50) break;
    }

    // Clear current user's cloud subcollections cleanly
    const subCollections = ['downloads', 'bookmarks', 'diamondClaims', 'unlockedApps', 'offerStates', 'preRegistrations'] as const;
    for (const sub of subCollections) {
      try {
        await deleteCollectionDocsInBatches(collection(firestore, 'users', currentUser.uid, sub), firestore);
      } catch {
        // Non-fatal if empty
      }
    }
    await Promise.allSettled([
      deleteDoc(doc(firestore, 'users', currentUser.uid, 'rewards', 'summary')),
      deleteDoc(doc(firestore, 'users', currentUser.uid, 'rewards', 'studioPass')),
    ]);
  }

  // Recreate /storeConfig/main fresh
  try {
    await deleteDoc(doc(firestore, 'storeConfig', 'main'));
  } catch {
    // Ignore if absent
  }
  await saveCloudStoreConfig(DEFAULT_STORE_CONFIG);

  // Purge any non-owner admin records and recreate owner admin records & schema version doc
  bootstrappedOwners.clear();
  await purgeNonOwnerAdminsInCloud();
  await setDoc(doc(firestore, 'system', 'schema'), {
    schemaVersion: 3,
    rebuiltAt: serverTimestamp(),
    rebuiltBy: currentUser.uid,
  });
  bootstrappedOwners.add(`v2:${currentUser.uid}`);

  return { deletedApps, deletedReports };
}


