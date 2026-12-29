import {
  collection,
  deleteDoc,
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
  type DocumentData,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  FIELD_LIMITS,
  FIELD_PATTERNS,
  LISTING_CATEGORY_IDS,
  type AdminEmailRecord,
  type AppCategory,
  type AppReport,
  type AppReview,
  type AppStatus,
  type CountryRuleMode,
  type DeveloperProfile,
  type DeveloperStatus,
  type ListingCategoryId,
  type OfferBadgeKind,
  type OfferItemKind,
  type Platform,
  type Release,
  type ReleaseAvailability,
  type ReportReason,
  type ReportStatus,
  type StaffRole,
  type StoreApp,
  type StoreConfig,
  type StoreOfferItem,
  type TrendingItem,
  type UserBookmark,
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
  const trimmed = (url || '').trim().slice(0, FIELD_LIMITS.urlMax);
  if (!trimmed) return '';
  if (FIELD_PATTERNS.httpOrEmpty.test(trimmed)) return trimmed;
  return '';
}

function isValidCoverForRules(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (
    trimmed.length >= 24 &&
    trimmed.length <= FIELD_LIMITS.coverDataUrlMax &&
    FIELD_PATTERNS.safeCoverDataUrl.test(trimmed)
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
      createdAt: String(offer.createdAt || new Date().toISOString()).slice(0, 48),
      appId: String(offer.appId || '').slice(0, 80),
      eligibleAppIds: Array.isArray(offer.eligibleAppIds)
        ? offer.eligibleAppIds
            .map((s) => String(s || '').trim().slice(0, 80))
            .filter(Boolean)
            .slice(0, 12)
        : [],
      rewardDiamonds: Math.max(0, Math.min(5000, Math.floor(Number(offer.rewardDiamonds || 0)))),
      bannerUrl: isValidCoverForRules(offer.bannerUrl || ''),
      targetSection: validTarget,
      enabled: offer.enabled !== false,
    };
  });

  const hiddenDefaultAppIds = (config.hiddenDefaultAppIds || [])
    .map((id) => String(id || '').trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 20);

  try {
    await setDoc(doc(firestore, 'storeConfig', 'main'), {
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
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Push a StoreApp to Firestore matching firestore.rules `isValidApp(data)` verbatim.
 * Checks if the document already exists in Firestore so edits to local-only items
 * cleanly create them in the cloud without triggering NOT_FOUND or immutable-field errors.
 */
export async function upsertCloudApp(
  app: StoreApp,
  isStaffWrite = true,
  options?: { preferCreate?: boolean }
): Promise<void> {
  const firestore = requireCloudWriteSession('publish app to the live store');
  const currentUser = auth!.currentUser!;
  const path = `apps/${app.id}`;
  const ref = doc(firestore, 'apps', app.id);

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
      app.releaseAvailability === 'not_published' ? 'not_published' : 'available',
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
    fileSizeBytes: Math.max(0, Math.floor(app.fileSizeBytes || 0)),
    license: (app.license || 'Free').trim().slice(0, 40) || 'Free',
    platforms: safePlatforms.length > 0 ? safePlatforms.slice(0, 6) : ['Android'],
    downloadUrl: isValidUrlForRules(app.downloadUrl || ''),
    githubRepoUrl: isValidGithubForRules(app.githubRepoUrl || ''),
    coverUrl: isValidCoverForRules(app.coverUrl || ''),
    coverPreset: (app.coverPreset || 'minimal-slate').slice(0, 64),
    featuredBgUrl: isValidCoverForRules(app.featuredBgUrl || ''),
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
    updatedAt: serverTimestamp(),
  };

  if (isStaffWrite) {
    editableFields.featured = Boolean(app.featured);
    editableFields.featuredGradient = (app.featuredGradient || '').slice(0, 160);
    editableFields.featuredOrder = Math.max(
      0,
      Math.min(999, Math.floor(app.featuredOrder || 0))
    );
    editableFields.reviewNote = (app.reviewNote || '').slice(0, 500);
    editableFields.diamondPrice = Math.max(
      0,
      Math.min(10000, Math.floor(Number(app.diamondPrice || 0)))
    );
    editableFields.downloadRewardDiamonds = Math.max(
      0,
      Math.min(50000, Math.floor(Number(app.downloadRewardDiamonds || 0)))
    );
  }

  const createPayload = {
    id: app.id,
    ...editableFields,
    featured: isStaffWrite ? Boolean(app.featured) : false,
    featuredGradient: isStaffWrite ? (app.featuredGradient || '').slice(0, 160) : '',
    featuredOrder: isStaffWrite
      ? Math.max(0, Math.min(999, Math.floor(app.featuredOrder || 0)))
      : 0,
    reviewNote: '',
    diamondPrice: isStaffWrite
      ? Math.max(0, Math.min(10000, Math.floor(Number(app.diamondPrice || 0))))
      : 0,
    downloadRewardDiamonds: isStaffWrite
      ? Math.max(0, Math.min(50000, Math.floor(Number(app.downloadRewardDiamonds || 0))))
      : 0,
    ownerId: currentUser.uid,
    downloadCount: 0,
    createdAt: serverTimestamp(),
  };

  const performWrite = async (): Promise<void> => {
    if (options?.preferCreate) {
      await setDoc(ref, createPayload);
      return;
    }
    let exists = false;
    try {
      const existingSnap = await getDoc(ref);
      exists = existingSnap.exists();
    } catch {
      // If get fails on a non-existent doc for a developer, fall through to setDoc create.
      exists = false;
    }
    if (!exists) {
      await setDoc(ref, createPayload);
    } else {
      await updateDoc(ref, editableFields);
    }
  };

  try {
    await performWrite();
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    const msg = error instanceof Error ? error.message : String(error);
    if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
      try {
        // Refresh cached ID token once in case email verification or role changed recently.
        await currentUser.getIdToken(true);
        if (options?.preferCreate) {
          let alreadyExists = false;
          try {
            const snap = await getDoc(ref);
            alreadyExists = snap.exists();
          } catch {
            alreadyExists = false;
          }
          if (alreadyExists) {
            throw new Error(
              `An app with Store ID "${app.id}" already exists in the live store. Choose a different Store ID or edit the existing app.`
            );
          }
        }
        await performWrite();
        return;
      } catch (retryError) {
        const retryMsg = retryError instanceof Error ? retryError.message : String(retryError);
        if (retryMsg.includes('already exists in the live store')) {
          throw retryError;
        }
        handleFirestoreError(retryError, OperationType.WRITE, path);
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
  const patch: Record<string, unknown> = {
    featured: Boolean(featured),
    featuredOrder: Math.max(0, Math.min(999, Math.floor(featuredOrder || 0))),
    updatedAt: serverTimestamp(),
  };
  if (typeof featuredGradient === 'string') {
    patch.featuredGradient = featuredGradient.slice(0, 160);
  }
  try {
    await updateDoc(doc(firestore, 'apps', appId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudAppStatus(
  appId: string,
  status: AppStatus,
  reviewNote?: string
): Promise<void> {
  const firestore = requireCloudWriteSession('update app visibility');
  const path = `apps/${appId}`;
  try {
    const patch: Record<string, unknown> = { status, updatedAt: serverTimestamp() };
    if (typeof reviewNote === 'string') {
      patch.reviewNote = reviewNote.slice(0, 500);
    }
    await updateDoc(doc(firestore, 'apps', appId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudApp(appId: string): Promise<void> {
  const firestore = requireCloudWriteSession('delete app');
  const path = `apps/${appId}`;
  try {
    const appRef = doc(firestore, 'apps', appId);
    const snap = await getDoc(appRef);
    if (!snap.exists()) return;
    // Remove version release records first
    try {
      const relSnap = await getDocs(
        query(collection(firestore, 'apps', appId, 'releases'), limit(30))
      );
      await Promise.all(
        relSnap.docs.map((d) => deleteDoc(doc(firestore, 'apps', appId, 'releases', d.id)))
      );
    } catch {
      // Proceed to delete parent app doc even if releases list is empty/restricted
    }
    await deleteDoc(appRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function incrementCloudDownloadCount(appId: string): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return;
  try {
    await updateDoc(doc(db, 'apps', appId), {
      downloadCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical online telemetry increment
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
  const path = `apps/${release.appId}/releases/${release.id}`;
  const ref = doc(firestore, 'apps', release.appId, 'releases', release.id);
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
  const performWrite = async (): Promise<void> => {
    let exists = false;
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
    } catch {
      exists = false;
    }
    if (exists) {
      await updateDoc(ref, editableReleaseFields);
    } else {
      await setDoc(ref, {
        id: release.id,
        appId: release.appId,
        ...editableReleaseFields,
        ownerId: currentUser.uid,
        createdAt: serverTimestamp(),
      });
    }
  };
  try {
    await performWrite();
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    const msg = error instanceof Error ? error.message : String(error);
    if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
      try {
        await currentUser.getIdToken(true);
        await performWrite();
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.WRITE, path);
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
  userPhoto: string
): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return;
  const uid = auth.currentUser.uid;
  const ref = doc(db, 'apps', appId, 'reviews', uid);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        userName: (userName || 'Member').slice(0, 100) || 'Member',
        userPhoto: isValidUrlForRules(userPhoto),
        rating: Math.max(1, Math.min(5, Math.round(rating))),
        comment: (comment || '').slice(0, 1200),
        updatedAt: serverTimestamp(),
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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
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
  const ref = doc(db, 'users', uid, 'bookmarks', app.id);
  try {
    if (remove) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        appId: app.id,
        appTitle: (app.title || app.id).slice(0, 80),
        category: app.category === 'games' || app.category === 'tools' ? app.category : 'apps',
        version: (app.currentVersion || '1.0.0').slice(0, 32),
        userId: uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.warn('Cloud bookmark sync skipped:', error);
  }
}

/** Check Firestore staff allowlist (`adminEmails` / `admins`) for signed-in verified Google users. */
export async function fetchCloudStaffRole(uid: string, email: string): Promise<StaffRole | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser?.emailVerified) return null;
  const cleanEmail = email.trim().toLowerCase();
  if (cleanEmail === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) return 'admin';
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
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, { role });
    } else {
      await setDoc(ref, {
        email: cleanEmail,
        role,
        addedBy: currentUser.uid,
        addedByEmail: (addedByEmail || currentUser.email || '').slice(0, 200),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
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
  try {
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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingStatus = String(snap.data()?.status || 'pending');
      const patch: Record<string, unknown> = {
        displayName: (input.displayName || 'Developer').trim().slice(0, 100) || 'Developer',
        studioName: (input.studioName || 'Studio').trim().slice(0, 80) || 'Studio',
        contactEmail: input.contactEmail.trim().slice(0, 200),
        website: isValidUrlForRules(input.website),
        bio: input.bio.trim().slice(0, 800),
        updatedAt: serverTimestamp(),
      };
      if (existingStatus === 'rejected') {
        patch.status = 'pending';
      }
      await updateDoc(ref, patch);
    }
  } catch (error) {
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
  try {
    await updateDoc(doc(firestore, 'developerProfiles', uid), {
      status,
      adminNote: adminNote.trim().slice(0, 500),
      reviewedBy: currentUser.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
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
  const path = `reports/${reportId}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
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
  try {
    await updateDoc(doc(firestore, 'reports', reportId), {
      status,
      resolutionNote: resolutionNote.trim().slice(0, 500),
      reviewedBy: currentUser.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
