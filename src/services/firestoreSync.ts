import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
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
  FIELD_LIMITS,
  FIELD_PATTERNS,
  type AppCategory,
  type AppReview,
  type AppStatus,
  type CountryRuleMode,
  type ListingCategoryId,
  type Platform,
  type Release,
  type ReleaseAvailability,
  type StoreApp,
  type StoreConfig,
  type TrendingItem,
  type UserBookmark,
} from '../types.ts';

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (typeof val === 'string' && val.trim()) return val;
  return new Date().toISOString();
}

function docToStoreApp(data: DocumentData, docId: string): StoreApp {
  return {
    id: typeof data.id === 'string' ? data.id : docId,
    title: typeof data.title === 'string' ? data.title : 'Untitled App',
    tagline: typeof data.tagline === 'string' ? data.tagline : '',
    description: typeof data.description === 'string' ? data.description : '',
    category: (data.category === 'games' || data.category === 'tools' ? data.category : 'apps') as AppCategory,
    listingCategory: typeof data.listingCategory === 'string' ? (data.listingCategory as ListingCategoryId) : undefined,
    releaseAvailability:
      data.releaseAvailability === 'not_published' ? 'not_published' : ('available' as ReleaseAvailability),
    countryMode:
      data.countryMode === 'allow' || data.countryMode === 'deny' ? data.countryMode : ('all' as CountryRuleMode),
    countries: Array.isArray(data.countries) ? data.countries.map(String) : [],
    authorName: typeof data.authorName === 'string' ? data.authorName : 'Studio Store',
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    currentVersion: typeof data.currentVersion === 'string' ? data.currentVersion : '1.0.0',
    releaseDate: typeof data.releaseDate === 'string' ? data.releaseDate : new Date().toISOString().slice(0, 10),
    fileName: typeof data.fileName === 'string' ? data.fileName : 'app.apk',
    fileSize: typeof data.fileSize === 'string' ? data.fileSize : '0 MB',
    fileSizeBytes: typeof data.fileSizeBytes === 'number' ? Math.max(0, Math.floor(data.fileSizeBytes)) : 0,
    license: typeof data.license === 'string' ? data.license : 'Free',
    platforms: Array.isArray(data.platforms) && data.platforms.length > 0 ? (data.platforms as Platform[]) : ['Android'],
    downloadUrl: typeof data.downloadUrl === 'string' ? data.downloadUrl : '',
    githubRepoUrl: typeof data.githubRepoUrl === 'string' ? data.githubRepoUrl : '',
    coverUrl: typeof data.coverUrl === 'string' ? data.coverUrl : '',
    coverPreset: typeof data.coverPreset === 'string' ? data.coverPreset : 'minimal-slate',
    featuredBgUrl: typeof data.featuredBgUrl === 'string' ? data.featuredBgUrl : '',
    featuredGradient: typeof data.featuredGradient === 'string' ? data.featuredGradient : '',
    featuredOrder: typeof data.featuredOrder === 'number' ? Math.max(0, Math.floor(data.featuredOrder)) : 0,
    sha256: typeof data.sha256 === 'string' ? data.sha256 : '',
    featured: Boolean(data.featured),
    status: (typeof data.status === 'string' ? data.status : 'published') as AppStatus,
    downloadCount: typeof data.downloadCount === 'number' ? Math.max(0, Math.floor(data.downloadCount)) : 0,
    changelog: typeof data.changelog === 'string' ? data.changelog : '',
    packageName: typeof data.packageName === 'string' ? data.packageName : '',
    minAndroid: typeof data.minAndroid === 'string' ? data.minAndroid : 'Android 8.0+',
    apkArch: typeof data.apkArch === 'string' ? data.apkArch : 'universal',
    ageRatingSystem: typeof data.ageRatingSystem === 'string' ? data.ageRatingSystem : 'PEGI',
    ageRatingValue: typeof data.ageRatingValue === 'string' ? data.ageRatingValue : '3',
    screenshots: Array.isArray(data.screenshots) ? data.screenshots.map(String) : [],
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    reviewNote: typeof data.reviewNote === 'string' ? data.reviewNote : '',
    diamondPrice: 0,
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
    rating: typeof data.rating === 'number' ? Math.max(1, Math.min(5, Math.round(data.rating))) : 5,
    comment: typeof data.comment === 'string' ? data.comment : '',
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function isOnlineWithDb(): boolean {
  return Boolean(db && (typeof navigator === 'undefined' || navigator.onLine));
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
  if (trimmed.length <= FIELD_LIMITS.coverDataUrlMax && FIELD_PATTERNS.safeCoverDataUrl.test(trimmed)) {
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
  if (/^https:\/\/github\.com\//i.test(trimmed)) return trimmed;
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
    console.warn('Cloud catalog fetch skipped:', error);
    return null;
  }
}

/** Staff full catalog query (only call when signed in as verified staff). */
export async function fetchCloudStaffApps(): Promise<StoreApp[] | null> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser) return null;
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

/** Fetch global storefront config (/storeConfig/main). */
export async function fetchCloudStoreConfig(): Promise<Partial<StoreConfig> | null> {
  if (!isOnlineWithDb() || !db) return null;
  const path = 'storeConfig/main';
  try {
    const snap = await getDoc(doc(db, 'storeConfig', 'main'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      announcementEnabled: Boolean(data.announcementEnabled),
      announcementText: typeof data.announcementText === 'string' ? data.announcementText : '',
      featuredIds: Array.isArray(data.featuredIds) ? data.featuredIds.map(String) : [],
      sectionOrder: Array.isArray(data.sectionOrder) ? data.sectionOrder : undefined,
      categories: Array.isArray(data.categories) ? data.categories : undefined,
      defaultTags: Array.isArray(data.defaultTags) ? data.defaultTags.map(String) : [],
      trendingItems: Array.isArray(data.trendingItems) ? (data.trendingItems as TrendingItem[]) : undefined,
    };
  } catch (error) {
    console.warn('Cloud storeConfig fetch skipped:', error);
    return null;
  }
}

/** Save global storefront config (matches isValidStoreConfig keys verbatim). */
export async function saveCloudStoreConfig(config: StoreConfig): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser) return;
  const path = 'storeConfig/main';
  const validSections = new Set(['featured', 'trending', 'suggested', 'apps', 'tools', 'games', 'recent']);
  const validCats = new Set(['apps', 'tools', 'games']);
  const sectionOrder = config.sectionOrder.filter((s) => validSections.has(s)).slice(0, 10);
  const categories = config.categories.filter((c) => validCats.has(c)).slice(0, 10);
  const trendingItems = (config.trendingItems || []).slice(0, 6).map((item) => ({
    id: String(item.id || 'item').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64),
    eyebrow: String(item.eyebrow || '').slice(0, 40),
    title: String(item.title || 'Featured').slice(0, 100),
    subtitle: String(item.subtitle || '').slice(0, 220),
    imageUrl: isValidCoverForRules(item.imageUrl || ''),
    appId: String(item.appId || '').slice(0, 80),
    ctaLabel: String(item.ctaLabel || 'Open').slice(0, 32),
    enabled: Boolean(item.enabled),
  }));

  try {
    await setDoc(doc(db, 'storeConfig', 'main'), {
      announcementEnabled: Boolean(config.announcementEnabled),
      announcementText: (config.announcementText || '').slice(0, 240),
      featuredIds: (config.featuredIds || []).slice(0, 12),
      sectionOrder: sectionOrder.length > 0 ? sectionOrder : ['featured', 'apps', 'tools', 'games'],
      categories: categories.length > 0 ? categories : ['apps', 'tools', 'games'],
      defaultTags: (config.defaultTags || []).slice(0, 24),
      trendingItems,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Push a StoreApp to Firestore matching firestore.rules `isValidApp(data)` keys verbatim.
 * Note: `diamondPrice` is intentionally omitted because firestore.rules `hasOnly` excludes it.
 */
export async function upsertCloudApp(app: StoreApp, isCreate: boolean): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser) return;
  const path = `apps/${app.id}`;
  const validSha = FIELD_PATTERNS.sha256.test(app.sha256 || '') ? (app.sha256 || '').trim() : '';
  const safePkg =
    app.packageName && /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(app.packageName.trim())
      ? app.packageName.trim().slice(0, 120)
      : '';
  const safePlatforms = (app.platforms || ['Android']).filter((p) =>
    ['Windows', 'macOS', 'Linux', 'Android', 'iOS', 'Web'].includes(p)
  );
  const safeShots = (app.screenshots || [])
    .map((s) => isValidCoverForRules(s))
    .filter(Boolean)
    .slice(0, 8);
  const safeTags = (app.tags || []).slice(0, 12);

  const payload: Record<string, unknown> = {
    id: app.id,
    title: (app.title || 'Untitled').trim().slice(0, 80),
    tagline: (app.tagline || app.title || 'Android app').trim().slice(0, 140),
    description: (app.description || app.tagline || app.title || 'Android application.').trim().slice(0, 4000),
    category: app.category === 'games' || app.category === 'tools' ? app.category : 'apps',
    listingCategory: app.listingCategory || app.category || 'apps',
    releaseAvailability: app.releaseAvailability === 'not_published' ? 'not_published' : 'available',
    countryMode: app.countryMode === 'allow' || app.countryMode === 'deny' ? app.countryMode : 'all',
    countries: (app.countries || []).slice(0, 40),
    authorName: (app.authorName || 'Studio Store').trim().slice(0, 80),
    ownerId: isCreate ? auth.currentUser.uid : app.ownerId || auth.currentUser.uid,
    currentVersion: (app.currentVersion || '1.0.0').trim().slice(0, 32),
    releaseDate: /^\d{4}-\d{2}-\d{2}$/.test(app.releaseDate || '')
      ? app.releaseDate
      : new Date().toISOString().slice(0, 10),
    fileName: (app.fileName || 'app.apk').trim().slice(0, 160),
    fileSize: (app.fileSize || '0 MB').trim().slice(0, 32),
    fileSizeBytes: Math.max(0, Math.floor(app.fileSizeBytes || 0)),
    license: (app.license || 'Free').trim().slice(0, 40),
    platforms: safePlatforms.length > 0 ? safePlatforms.slice(0, 6) : ['Android'],
    downloadUrl: isValidUrlForRules(app.downloadUrl || ''),
    githubRepoUrl: isValidGithubForRules(app.githubRepoUrl || ''),
    coverUrl: isValidCoverForRules(app.coverUrl || ''),
    coverPreset: (app.coverPreset || 'minimal-slate').slice(0, 64),
    featuredBgUrl: isValidCoverForRules(app.featuredBgUrl || ''),
    featuredGradient: (app.featuredGradient || '').slice(0, 160),
    featuredOrder: Math.max(0, Math.min(999, Math.floor(app.featuredOrder || 0))),
    sha256: validSha,
    featured: Boolean(app.featured),
    status: app.status || 'published',
    downloadCount: isCreate ? 0 : Math.max(0, Math.floor(app.downloadCount || 0)),
    changelog: (app.changelog || '').slice(0, 2000),
    packageName: safePkg,
    minAndroid: (app.minAndroid || 'Android 8.0+').slice(0, 32),
    apkArch: (app.apkArch || 'universal').slice(0, 32),
    ageRatingSystem: (app.ageRatingSystem || 'PEGI').slice(0, 24),
    ageRatingValue: (app.ageRatingValue || '3').slice(0, 24),
    screenshots: safeShots,
    tags: safeTags,
    reviewNote: (app.reviewNote || '').slice(0, 500),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isCreate) {
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'apps', app.id), payload);
    } else {
      await updateDoc(doc(db, 'apps', app.id), payload);
    }
  } catch (error) {
    console.warn(`Cloud app sync skipped for ${path}:`, error);
  }
}

export async function updateCloudAppStatus(
  appId: string,
  status: AppStatus,
  reviewNote?: string
): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser) return;
  try {
    const patch: Record<string, unknown> = { status, updatedAt: serverTimestamp() };
    if (typeof reviewNote === 'string') {
      patch.reviewNote = reviewNote.slice(0, 500);
    }
    await updateDoc(doc(db, 'apps', appId), patch);
  } catch (error) {
    console.warn(`Cloud status update skipped for apps/${appId}:`, error);
  }
}

export async function deleteCloudApp(appId: string): Promise<void> {
  if (!isOnlineWithDb() || !db || !auth?.currentUser) return;
  try {
    await deleteDoc(doc(db, 'apps', appId));
  } catch (error) {
    console.warn(`Cloud delete skipped for apps/${appId}:`, error);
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
  if (!isOnlineWithDb() || !db || !auth?.currentUser) return;
  const validSha = FIELD_PATTERNS.sha256.test(release.sha256 || '') ? (release.sha256 || '').trim() : '';
  try {
    await setDoc(doc(db, 'apps', release.appId, 'releases', release.id), {
      id: release.id,
      appId: release.appId,
      version: release.version.slice(0, 32),
      releaseDate: /^\d{4}-\d{2}-\d{2}$/.test(release.releaseDate)
        ? release.releaseDate
        : new Date().toISOString().slice(0, 10),
      notes: (release.notes || '').slice(0, 2000),
      fileName: (release.fileName || 'app.apk').slice(0, 160),
      fileSize: (release.fileSize || '0 MB').slice(0, 32),
      downloadUrl: isValidUrlForRules(release.downloadUrl || ''),
      sha256: validSha,
      ownerId: auth.currentUser.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn(`Cloud release sync skipped for ${release.appId}/${release.id}:`, error);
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
  if (!isOnlineWithDb() || !db || !auth?.currentUser) return;
  const uid = auth.currentUser.uid;
  const ref = doc(db, 'apps', appId, 'reviews', uid);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        userName: (userName || 'Member').slice(0, 100),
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
        userName: (userName || 'Member').slice(0, 100),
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
  if (!isOnlineWithDb() || !db || !auth?.currentUser) return;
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
        category: (data.category === 'games' || data.category === 'tools' ? data.category : 'apps') as AppCategory,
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
