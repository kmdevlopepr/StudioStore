import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase.ts';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_STORE_CONFIG,
  DIAMONDS_PER_DOWNLOAD,
  FIELD_LIMITS,
  FIELD_PATTERNS,
  type AdminEmailRecord,
  type AdminRecord,
  type AppFormInput,
  type AppReport,
  type AppReview,
  type AppStatus,
  type DeveloperProfile,
  type DeveloperStatus,
  type DiamondClaim,
  type DiamondSummary,
  type Release,
  type ReportReason,
  type ReportStatus,
  type StaffAccess,
  type StaffRole,
  type StoreApp,
  type StoreConfig,
  type UserBookmark,
  type UserDownload,
} from '../types.ts';
import { SHOWCASE_APPS, SHOWCASE_RELEASES } from '../data/showcaseCatalog.ts';
import { compareVersions } from '../utils/deviceUpdates.ts';
import { buildDiamondClaimId } from '../utils/diamonds.ts';
import { normalizeCountriesList } from '../utils/countryAvailability.ts';
import { LISTING_CATEGORY_IDS } from '../types.ts';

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

function sanitizeScreenshots(shots: string[]): string[] {
  const clean: string[] = [];
  for (const raw of shots) {
    const s = raw.trim();
    if (!s) continue;
    const validHttp = s.length <= FIELD_LIMITS.urlMax && FIELD_PATTERNS.httpOrEmpty.test(s);
    const validData =
      s.length <= FIELD_LIMITS.coverDataUrlMax && FIELD_PATTERNS.safeCoverDataUrl.test(s);
    if (validHttp || validData) {
      clean.push(s);
    }
    if (clean.length >= FIELD_LIMITS.screenshotsCountMax) break;
  }
  return clean;
}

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
  const validCoverHttp =
    coverTrimmed.length <= FIELD_LIMITS.urlMax && FIELD_PATTERNS.httpOrEmpty.test(coverTrimmed);
  const validCoverData =
    coverTrimmed.length <= FIELD_LIMITS.coverDataUrlMax &&
    FIELD_PATTERNS.safeCoverDataUrl.test(coverTrimmed);
  if (!validCoverHttp && !validCoverData) {
    return 'App icon must be a valid https:// URL, built-in preset, or uploaded PNG/JPEG/WebP image (under 100 KB).';
  }
  const bgTrimmed = (input.featuredBgUrl || '').trim();
  const validBgHttp =
    bgTrimmed.length <= FIELD_LIMITS.urlMax && FIELD_PATTERNS.httpOrEmpty.test(bgTrimmed);
  const validBgData =
    bgTrimmed.length <= FIELD_LIMITS.coverDataUrlMax &&
    FIELD_PATTERNS.safeCoverDataUrl.test(bgTrimmed);
  if (!validBgHttp && !validBgData) {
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

export async function checkStaffAccess(user: User | null): Promise<StaffAccess> {
  const none: StaffAccess = { isStaff: false, isFullAdmin: false, isOwner: false, role: null };
  if (!user || !user.emailVerified) return none;

  const emailLower = (user.email || '').trim().toLowerCase();
  if (emailLower === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    return { isStaff: true, isFullAdmin: true, isOwner: true, role: 'owner' };
  }

  let matchedRole: StaffRole | null = null;

  if (emailLower && FIELD_PATTERNS.emailId.test(emailLower)) {
    try {
      const emailSnap = await getDoc(doc(db, 'adminEmails', emailLower));
      if (emailSnap.exists()) {
        const data = emailSnap.data() as Partial<AdminEmailRecord>;
        matchedRole = data.role === 'moderator' ? 'moderator' : 'admin';
      }
    } catch (error) {
      console.warn('Admin email check returned none:', error);
    }
  }

  if (matchedRole !== 'admin') {
    try {
      const uidSnap = await getDoc(doc(db, 'admins', user.uid));
      if (uidSnap.exists()) {
        const data = uidSnap.data() as Partial<AdminRecord>;
        const uidRole: StaffRole = data.role === 'moderator' ? 'moderator' : 'admin';
        if (uidRole === 'admin' || !matchedRole) {
          matchedRole = uidRole;
        }
      }
    } catch (error) {
      console.warn('Admin UID check returned none:', error);
    }
  }

  if (!matchedRole) return none;
  return {
    isStaff: true,
    isFullAdmin: matchedRole === 'admin',
    isOwner: false,
    role: matchedRole,
  };
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  const access = await checkStaffAccess(user);
  return access.isStaff;
}

export async function syncUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}/private/profile`;
  try {
    const ref = doc(db, 'users', user.uid, 'private', 'profile');
    const existing = await getDoc(ref);
    const email = sanitizeString(user.email || '', FIELD_LIMITS.emailMax);
    const displayName = sanitizeString(
      user.displayName || 'Store Member',
      FIELD_LIMITS.displayNameMax
    );
    const rawPhoto = user.photoURL || '';
    const photoURL = FIELD_PATTERNS.httpOrEmpty.test(rawPhoto)
      ? rawPhoto.slice(0, FIELD_LIMITS.urlMax)
      : '';

    if (!email) return;

    if (!existing.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email,
        displayName,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchStoreConfig(): Promise<StoreConfig> {
  try {
    const snap = await getDoc(doc(db, 'storeConfig', 'main'));
    if (!snap.exists()) return { ...DEFAULT_STORE_CONFIG };
    const data = snap.data() as Partial<StoreConfig>;
    return {
      announcementEnabled: Boolean(data.announcementEnabled),
      announcementText:
        typeof data.announcementText === 'string' ? data.announcementText : '',
      featuredIds: Array.isArray(data.featuredIds) ? data.featuredIds : [],
      sectionOrder:
        Array.isArray(data.sectionOrder) && data.sectionOrder.length > 0
          ? data.sectionOrder
          : DEFAULT_STORE_CONFIG.sectionOrder,
      categories:
        Array.isArray(data.categories) && data.categories.length > 0
          ? data.categories
          : DEFAULT_STORE_CONFIG.categories,
      defaultTags: Array.isArray(data.defaultTags)
        ? data.defaultTags
        : DEFAULT_STORE_CONFIG.defaultTags,
      updatedAt: data.updatedAt,
    };
  } catch {
    return { ...DEFAULT_STORE_CONFIG };
  }
}

export async function saveStoreConfig(config: StoreConfig): Promise<void> {
  const path = 'storeConfig/main';
  try {
    const payload = {
      announcementEnabled: Boolean(config.announcementEnabled),
      announcementText: sanitizeString(config.announcementText, FIELD_LIMITS.announcementMax),
      featuredIds: config.featuredIds.slice(0, FIELD_LIMITS.featuredIdsMax),
      sectionOrder: config.sectionOrder.slice(0, FIELD_LIMITS.sectionOrderMax),
      categories: config.categories.slice(0, FIELD_LIMITS.categoriesMax),
      defaultTags: sanitizeTags(config.defaultTags).slice(0, FIELD_LIMITS.defaultTagsMax),
      updatedAt: serverTimestamp(),
    };
    const existing = await getDoc(doc(db, 'storeConfig', 'main'));
    if (existing.exists()) {
      await updateDoc(doc(db, 'storeConfig', 'main'), payload);
    } else {
      await setDoc(doc(db, 'storeConfig', 'main'), payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchStoreApps(includeDrafts: boolean): Promise<StoreApp[]> {
  const path = 'apps';
  try {
    const q = includeDrafts
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('status', '==', 'published'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as StoreApp);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchDeveloperApps(uid: string): Promise<StoreApp[]> {
  const path = 'apps';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as StoreApp);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAppReleases(appId: string): Promise<Release[]> {
  const path = `apps/${appId}/releases`;
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as Release);
    return list.sort((a, b) => {
      const dateCmp = b.releaseDate.localeCompare(a.releaseDate);
      if (dateCmp !== 0) return dateCmp;
      return compareVersions(b.version, a.version);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchRecentReleaseActivity(
  apps: StoreApp[]
): Promise<{ release: Release; appTitle: string; category: StoreApp['category'] }[]> {
  const realApps = apps.filter((a) => !a.isSamplePreview).slice(0, 18);
  const results = await Promise.allSettled(
    realApps.map(async (app) => {
      const list = await fetchAppReleases(app.id);
      return list.map((release) => ({
        release,
        appTitle: app.title,
        category: app.category,
      }));
    })
  );
  const merged: { release: Release; appTitle: string; category: StoreApp['category'] }[] = [];
  for (const r of results) {
    if (r.status === 'fulfilled') merged.push(...r.value);
  }
  return merged.sort((a, b) => b.release.releaseDate.localeCompare(a.release.releaseDate));
}

export async function saveApp(
  input: AppFormInput,
  user: User,
  isEditing: boolean,
  options?: { isStaffWrite?: boolean }
): Promise<void> {
  const validationError = validateAppForm(input);
  if (validationError) throw new Error(validationError);

  const isStaffWrite = options?.isStaffWrite !== false;
  const id = input.id.trim();
  const path = `apps/${id}`;
  const docRef = doc(db, 'apps', id);

  const safeStatus: AppStatus = isStaffWrite
    ? input.status
    : input.status === 'pending_review'
    ? 'pending_review'
    : 'draft';

  const baseFields = {
    title: sanitizeString(input.title, FIELD_LIMITS.titleMax),
    tagline: sanitizeString(input.tagline, FIELD_LIMITS.taglineMax),
    description: sanitizeString(input.description, FIELD_LIMITS.descriptionMax),
    category: input.category,
    listingCategory: (LISTING_CATEGORY_IDS as readonly string[]).includes(input.listingCategory)
      ? input.listingCategory
      : input.category,
    releaseAvailability:
      input.releaseAvailability === 'not_published' ? 'not_published' : 'available',
    countryMode:
      input.countryMode === 'allow' || input.countryMode === 'deny' ? input.countryMode : 'all',
    countries:
      input.countryMode === 'allow' || input.countryMode === 'deny'
        ? normalizeCountriesList(input.countries)
        : [],
    authorName: sanitizeString(input.authorName, FIELD_LIMITS.authorNameMax),
    currentVersion: sanitizeString(input.currentVersion, FIELD_LIMITS.versionMax),
    releaseDate: input.releaseDate.trim(),
    fileName: sanitizeString(input.fileName, FIELD_LIMITS.fileNameMax),
    fileSize: sanitizeString(input.fileSize, FIELD_LIMITS.fileSizeMax),
    fileSizeBytes: Math.max(0, Math.floor(input.fileSizeBytes || 0)),
    license: sanitizeString(input.license, FIELD_LIMITS.licenseMax),
    platforms: input.platforms.slice(0, 6),
    downloadUrl: sanitizeString(input.downloadUrl, FIELD_LIMITS.urlMax),
    githubRepoUrl: sanitizeString(input.githubRepoUrl, FIELD_LIMITS.urlMax),
    coverUrl: sanitizeString(input.coverUrl, FIELD_LIMITS.coverDataUrlMax),
    coverPreset: sanitizeString(input.coverPreset || 'minimal-slate', 64),
    featuredBgUrl: sanitizeString(input.featuredBgUrl || '', FIELD_LIMITS.coverDataUrlMax),
    sha256: sanitizeString(input.sha256, FIELD_LIMITS.sha256Max),
    status: safeStatus,
    changelog: sanitizeString(input.changelog, FIELD_LIMITS.changelogMax),
    packageName: sanitizeString(input.packageName, FIELD_LIMITS.packageNameMax),
    minAndroid: sanitizeString(input.minAndroid || 'Android 8.0+', FIELD_LIMITS.minAndroidMax),
    apkArch: sanitizeString(input.apkArch || 'universal', FIELD_LIMITS.apkArchMax),
    ageRatingSystem: sanitizeString(
      input.ageRatingSystem || 'PEGI',
      FIELD_LIMITS.ageRatingSystemMax
    ),
    ageRatingValue: sanitizeString(
      input.ageRatingValue || '3',
      FIELD_LIMITS.ageRatingValueMax
    ),
    screenshots: sanitizeScreenshots(input.screenshots || []),
    tags: sanitizeTags(input.tags || []),
    updatedAt: serverTimestamp(),
  };

  const staffOnlyFields = isStaffWrite
    ? {
        featured: Boolean(input.featured),
        featuredGradient: sanitizeString(
          input.featuredGradient || '',
          FIELD_LIMITS.featuredGradientMax
        ),
        featuredOrder: Math.max(0, Math.min(999, Math.floor(input.featuredOrder || 0))),
      }
    : {};

  try {
    if (isEditing) {
      await updateDoc(docRef, {
        ...baseFields,
        ...staffOnlyFields,
      });
    } else {
      let existsAlready = false;
      try {
        const existingSnap = await getDoc(docRef);
        existsAlready = existingSnap.exists();
      } catch (readError) {
        console.warn('Pre-create existence check skipped:', path, readError);
      }
      if (existsAlready) {
        throw new Error(
          `An app with Store ID "${id}" already exists. Choose a different Store ID or edit the existing app.`
        );
      }
      const releaseId = `v-${input.currentVersion.trim().replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 48) || 'initial'}`;
      const batch = writeBatch(db);
      batch.set(docRef, {
        id,
        ...baseFields,
        featured: isStaffWrite ? Boolean(input.featured) : false,
        featuredGradient: isStaffWrite
          ? sanitizeString(input.featuredGradient || '', FIELD_LIMITS.featuredGradientMax)
          : '',
        featuredOrder: isStaffWrite
          ? Math.max(0, Math.min(999, Math.floor(input.featuredOrder || 0)))
          : 0,
        ownerId: user.uid,
        downloadCount: 0,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'apps', id, 'releases', releaseId), {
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
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('An app with Store ID')) {
      throw error;
    }
    handleFirestoreError(error, isEditing ? OperationType.UPDATE : OperationType.CREATE, path);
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
  user: User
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
  const path = `apps/${app.id}/releases/${releaseId}`;

  try {
    const releaseRef = doc(db, 'apps', app.id, 'releases', releaseId);
    const existingRel = await getDoc(releaseRef);
    if (existingRel.exists()) {
      throw new Error(
        `Version v${release.version.trim()} already exists for ${app.title}. Enter a newer version number.`
      );
    }
    const batch = writeBatch(db);
    batch.set(releaseRef, {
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
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'apps', app.id), {
      currentVersion: sanitizeString(release.version, FIELD_LIMITS.versionMax),
      releaseDate: release.releaseDate.trim(),
      fileName: sanitizeString(release.fileName, FIELD_LIMITS.fileNameMax),
      fileSize: sanitizeString(release.fileSize, FIELD_LIMITS.fileSizeMax),
      fileSizeBytes: Math.max(0, Math.floor(release.fileSizeBytes || 0)),
      downloadUrl: sanitizeString(release.downloadUrl, FIELD_LIMITS.urlMax),
      sha256: sanitizeString(release.sha256, FIELD_LIMITS.sha256Max),
      changelog: sanitizeString(release.notes, FIELD_LIMITS.changelogMax),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists for')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setAppStatus(
  appId: string,
  status: AppStatus,
  reviewNote?: string
): Promise<void> {
  const path = `apps/${appId}`;
  try {
    const patch: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (typeof reviewNote === 'string') {
      patch.reviewNote = sanitizeString(reviewNote, FIELD_LIMITS.noteMax);
    }
    await updateDoc(doc(db, 'apps', appId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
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
  const path = `apps/${appId}`;
  try {
    const patch: Record<string, unknown> = {
      featured,
      featuredOrder: Math.max(0, Math.min(999, Math.floor(featuredOrder))),
      updatedAt: serverTimestamp(),
    };
    if (typeof featuredGradient === 'string') {
      patch.featuredGradient = sanitizeString(
        featuredGradient,
        FIELD_LIMITS.featuredGradientMax
      );
    }
    await updateDoc(doc(db, 'apps', appId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStoreApp(appId: string): Promise<void> {
  const path = `apps/${appId}`;
  try {
    while (true) {
      const releasesSnap = await getDocs(
        query(collection(db, 'apps', appId, 'releases'), limit(400))
      );
      if (releasesSnap.empty) break;
      const batch = writeBatch(db);
      releasesSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      if (releasesSnap.size < 400) break;
    }
    await deleteDoc(doc(db, 'apps', appId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------
// Reviews & Ratings
// ---------------------------------------------------------
function reviewMillis(r: AppReview): number {
  const ts = r.updatedAt as { toMillis?: () => number; seconds?: number } | undefined;
  if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
  if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

export async function fetchAppReviews(appId: string): Promise<AppReview[]> {
  const path = `apps/${appId}/reviews`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => d.data() as AppReview)
      .sort((a, b) => reviewMillis(b) - reviewMillis(a));
  } catch (error) {
    console.error('Could not load reviews:', path, error);
    throw error;
  }
}

export async function saveAppReview(
  appId: string,
  user: User,
  rating: number,
  comment: string
): Promise<void> {
  const clamped = Math.max(1, Math.min(5, Math.round(rating)));
  const path = `apps/${appId}/reviews/${user.uid}`;
  const ref = doc(db, 'apps', appId, 'reviews', user.uid);
  const rawPhoto = user.photoURL || '';
  const userPhoto = FIELD_PATTERNS.httpOrEmpty.test(rawPhoto)
    ? rawPhoto.slice(0, FIELD_LIMITS.urlMax)
    : '';
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        rating: clamped,
        comment: sanitizeString(comment, FIELD_LIMITS.reviewCommentMax),
        userName: sanitizeString(user.displayName || 'Store Member', FIELD_LIMITS.displayNameMax),
        userPhoto,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: user.uid,
        appId,
        userId: user.uid,
        userName: sanitizeString(user.displayName || 'Store Member', FIELD_LIMITS.displayNameMax),
        userPhoto,
        rating: clamped,
        comment: sanitizeString(comment, FIELD_LIMITS.reviewCommentMax),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAppReview(appId: string, reviewUserId: string): Promise<void> {
  const path = `apps/${appId}/reviews/${reviewUserId}`;
  try {
    await deleteDoc(doc(db, 'apps', appId, 'reviews', reviewUserId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------
// Moderation Reports
// ---------------------------------------------------------
export async function submitAppReport(
  app: StoreApp,
  user: User,
  reason: ReportReason,
  details: string
): Promise<void> {
  const reportId = `rep-${app.id}-${Date.now()}`;
  const path = `reports/${reportId}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      id: reportId,
      appId: app.id,
      appTitle: sanitizeString(app.title, FIELD_LIMITS.titleMax),
      appOwnerId: sanitizeString(app.ownerId || 'showcase', 128),
      reporterId: user.uid,
      reporterEmail: sanitizeString(user.email || '', FIELD_LIMITS.emailMax),
      reason,
      details: sanitizeString(details, FIELD_LIMITS.reportDetailsMax),
      status: 'open',
      resolutionNote: '',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitReviewReport(
  app: StoreApp,
  review: AppReview,
  user: User,
  details: string
): Promise<void> {
  const snippet = review.comment ? ` — "${review.comment.slice(0, 220)}"` : '';
  const summary = `Reported review by ${review.userName} (${review.rating}/5)${snippet}${
    details.trim() ? `\nReporter note: ${details.trim()}` : ''
  }`;
  await submitAppReport(app, user, 'abusive_review', summary);
}

export async function fetchAllReports(): Promise<AppReport[]> {
  try {
    const snap = await getDocs(query(collection(db, 'reports'), limit(100)));
    return snap.docs.map((d) => d.data() as AppReport);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reports');
  }
}

export async function fetchDeveloperReports(uid: string): Promise<AppReport[]> {
  try {
    const q = query(collection(db, 'reports'), where('appOwnerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AppReport);
  } catch (error) {
    console.warn('Could not load developer reports:', error);
    return [];
  }
}

export async function resolveReport(
  reportId: string,
  status: ReportStatus,
  resolutionNote: string,
  reviewerUid: string
): Promise<void> {
  const path = `reports/${reportId}`;
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      resolutionNote: sanitizeString(resolutionNote, FIELD_LIMITS.noteMax),
      reviewedBy: reviewerUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------
// Developer Profiles & Approval
// ---------------------------------------------------------
export async function fetchMyDeveloperProfile(uid: string): Promise<DeveloperProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'developerProfiles', uid));
    return snap.exists() ? (snap.data() as DeveloperProfile) : null;
  } catch {
    return null;
  }
}

export async function fetchAllDeveloperProfiles(): Promise<DeveloperProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'developerProfiles'), limit(100)));
    return snap.docs.map((d) => d.data() as DeveloperProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'developerProfiles');
  }
}

export async function submitDeveloperProfile(
  user: User,
  input: {
    displayName: string;
    studioName: string;
    contactEmail: string;
    website: string;
    bio: string;
  }
): Promise<void> {
  const path = `developerProfiles/${user.uid}`;
  const ref = doc(db, 'developerProfiles', user.uid);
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

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: sanitizeString(user.email || input.contactEmail, FIELD_LIMITS.emailMax),
        displayName: sanitizeString(
          input.displayName || user.displayName || 'Developer',
          FIELD_LIMITS.displayNameMax
        ),
        studioName: sanitizeString(input.studioName, FIELD_LIMITS.studioNameMax),
        contactEmail: sanitizeString(input.contactEmail, FIELD_LIMITS.emailMax),
        website: sanitizeString(websiteTrimmed, FIELD_LIMITS.urlMax),
        bio: sanitizeString(input.bio, FIELD_LIMITS.bioMax),
        status: 'pending',
        adminNote: '',
        reviewedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const prev = existing.data() as DeveloperProfile;
      if (prev.status === 'revoked') {
        throw new Error('Developer access has been revoked by an administrator.');
      }
      const patch: Record<string, unknown> = {
        displayName: sanitizeString(
          input.displayName || prev.displayName,
          FIELD_LIMITS.displayNameMax
        ),
        studioName: sanitizeString(input.studioName, FIELD_LIMITS.studioNameMax),
        contactEmail: sanitizeString(input.contactEmail, FIELD_LIMITS.emailMax),
        website: sanitizeString(websiteTrimmed, FIELD_LIMITS.urlMax),
        bio: sanitizeString(input.bio, FIELD_LIMITS.bioMax),
        updatedAt: serverTimestamp(),
      };
      if (prev.status === 'rejected') {
        patch.status = 'pending';
      }
      await updateDoc(ref, patch);
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('revoked')) throw error;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function reviewDeveloperProfile(
  uid: string,
  status: DeveloperStatus,
  adminNote: string,
  reviewerUid: string
): Promise<void> {
  const path = `developerProfiles/${uid}`;
  try {
    await updateDoc(doc(db, 'developerProfiles', uid), {
      status,
      adminNote: sanitizeString(adminNote, FIELD_LIMITS.noteMax),
      reviewedBy: reviewerUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------
// User Downloads, Bookmarks & Diamonds
// ---------------------------------------------------------
export async function recordUserDownload(app: StoreApp, user: User): Promise<boolean> {
  if (app.isSamplePreview || !user.emailVerified) return false;
  const appPath = `apps/${app.id}`;
  const dlId = `${app.id}-${Date.now()}`;
  const dlPath = `users/${user.uid}/downloads/${dlId}`;
  try {
    await updateDoc(doc(db, 'apps', app.id), {
      downloadCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'users', user.uid, 'downloads', dlId), {
      id: dlId,
      appId: app.id,
      appTitle: sanitizeString(app.title, FIELD_LIMITS.titleMax),
      version: sanitizeString(app.currentVersion, FIELD_LIMITS.versionMax),
      category: app.category,
      userId: user.uid,
      downloadedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    console.warn('Download log skipped:', appPath, dlPath, error);
    return false;
  }
}

function downloadSortMillis(entry: UserDownload): number {
  const ts = entry.downloadedAt as { toMillis?: () => number; seconds?: number } | undefined;
  if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
  if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
  const m = entry.id.match(/-(\d{10,})$/);
  return m ? Number(m[1]) : 0;
}

export async function fetchUserLibrary(uid: string): Promise<{
  downloads: UserDownload[];
  bookmarks: UserBookmark[];
}> {
  try {
    const [dlSnap, bmSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'users', uid, 'downloads'), where('userId', '==', uid), limit(50))
      ),
      getDocs(
        query(collection(db, 'users', uid, 'bookmarks'), where('userId', '==', uid), limit(50))
      ),
    ]);
    const downloads = dlSnap.docs
      .map((d) => d.data() as UserDownload)
      .sort((a, b) => downloadSortMillis(b) - downloadSortMillis(a));
    return {
      downloads,
      bookmarks: bmSnap.docs.map((d) => d.data() as UserBookmark),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}`);
  }
}

function claimSortMillis(entry: DiamondClaim): number {
  const ts = entry.claimedAt as { toMillis?: () => number; seconds?: number } | string | undefined;
  if (typeof ts === 'string') return Date.parse(ts) || 0;
  if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
  if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

export async function fetchUserDiamonds(uid: string): Promise<{
  summary: DiamondSummary | null;
  claims: DiamondClaim[];
}> {
  try {
    const [sumSnap, claimsSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid, 'rewards', 'summary')),
      getDocs(
        query(collection(db, 'users', uid, 'diamondClaims'), where('userId', '==', uid), limit(60))
      ),
    ]);
    const claims = claimsSnap.docs
      .map((d) => d.data() as DiamondClaim)
      .sort((a, b) => claimSortMillis(b) - claimSortMillis(a));
    return {
      summary: sumSnap.exists() ? (sumSnap.data() as DiamondSummary) : null,
      claims,
    };
  } catch (error) {
    console.warn('Could not load diamond balance:', error);
    return { summary: null, claims: [] };
  }
}

export async function awardDownloadDiamonds(
  app: StoreApp,
  version: string,
  user: User
): Promise<{ awarded: boolean; diamonds: number; claimId: string }> {
  const claimId = buildDiamondClaimId(app.id, version);
  const summaryRef = doc(db, 'users', user.uid, 'rewards', 'summary');
  const claimRef = doc(db, 'users', user.uid, 'diamondClaims', claimId);
  try {
    const [claimSnap, sumSnap] = await Promise.all([getDoc(claimRef), getDoc(summaryRef)]);
    const currentBalance = sumSnap.exists()
      ? (sumSnap.data() as DiamondSummary).diamonds || 0
      : 0;
    if (claimSnap.exists()) {
      return { awarded: false, diamonds: currentBalance, claimId };
    }

    const batch = writeBatch(db);
    batch.set(claimRef, {
      id: claimId,
      userId: user.uid,
      appId: sanitizeString(app.id, FIELD_LIMITS.appIdMax),
      appTitle: sanitizeString(app.title, FIELD_LIMITS.titleMax),
      version: sanitizeString(version, FIELD_LIMITS.versionMax),
      amount: DIAMONDS_PER_DOWNLOAD,
      claimedAt: serverTimestamp(),
    });

    if (sumSnap.exists()) {
      batch.update(summaryRef, {
        diamonds: increment(DIAMONDS_PER_DOWNLOAD),
        totalEarned: increment(DIAMONDS_PER_DOWNLOAD),
        downloadsRewarded: increment(1),
        lastClaimId: claimId,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(summaryRef, {
        userId: user.uid,
        diamonds: DIAMONDS_PER_DOWNLOAD,
        totalEarned: DIAMONDS_PER_DOWNLOAD,
        downloadsRewarded: 1,
        lastClaimId: claimId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return {
      awarded: true,
      diamonds: currentBalance + DIAMONDS_PER_DOWNLOAD,
      claimId,
    };
  } catch (error) {
    console.warn('Diamond reward claim skipped:', claimId, error);
    return { awarded: false, diamonds: 0, claimId };
  }
}

export async function toggleBookmark(
  app: StoreApp,
  user: User,
  currentlySaved: boolean
): Promise<void> {
  if (app.isSamplePreview) return;
  const path = `users/${user.uid}/bookmarks/${app.id}`;
  const ref = doc(db, 'users', user.uid, 'bookmarks', app.id);
  try {
    if (currentlySaved) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        appId: app.id,
        appTitle: sanitizeString(app.title, FIELD_LIMITS.titleMax),
        category: app.category,
        version: sanitizeString(app.currentVersion, FIELD_LIMITS.versionMax),
        userId: user.uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, currentlySaved ? OperationType.DELETE : OperationType.CREATE, path);
  }
}

export async function importSampleCatalog(user: User): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const app of SHOWCASE_APPS.slice(0, 6)) {
      batch.set(doc(db, 'apps', app.id), {
        id: app.id,
        title: app.title,
        tagline: app.tagline,
        description: app.description,
        category: app.category,
        authorName: app.authorName,
        ownerId: user.uid,
        currentVersion: app.currentVersion,
        releaseDate: app.releaseDate,
        fileName: app.fileName,
        fileSize: app.fileSize,
        fileSizeBytes: Math.floor(app.fileSizeBytes),
        license: app.license,
        platforms: app.platforms,
        downloadUrl: app.downloadUrl,
        githubRepoUrl: app.githubRepoUrl,
        coverUrl: app.coverUrl,
        coverPreset: app.coverPreset,
        featuredGradient: app.featuredGradient || '',
        featuredOrder: app.featuredOrder || 0,
        sha256: app.sha256,
        featured: app.featured,
        status: 'published',
        downloadCount: 0,
        changelog: app.changelog,
        packageName: app.packageName || '',
        minAndroid: app.minAndroid || 'Android 8.0+',
        apkArch: app.apkArch || 'universal',
        ageRatingSystem: app.ageRatingSystem || 'PEGI',
        ageRatingValue: app.ageRatingValue || '3',
        screenshots: [],
        tags: sanitizeTags(app.tags || []),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const rels = SHOWCASE_RELEASES[app.id] || [
        {
          id: `v-${app.currentVersion.replace(/[^a-zA-Z0-9]+/g, '-')}`,
          appId: app.id,
          version: app.currentVersion,
          releaseDate: app.releaseDate,
          notes: app.changelog,
          fileName: app.fileName,
          fileSize: app.fileSize,
          downloadUrl: app.downloadUrl,
          sha256: app.sha256,
          ownerId: user.uid,
        },
      ];
      for (const rel of rels) {
        batch.set(doc(db, 'apps', app.id, 'releases', rel.id), {
          ...rel,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'apps');
  }
}

// ---------------------------------------------------------
// Team & Roles
// ---------------------------------------------------------
export async function fetchAdmins(): Promise<AdminRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => d.data() as AdminRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function fetchAdminEmails(): Promise<AdminEmailRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'adminEmails'), limit(100)));
    return snap.docs.map((d) => d.data() as AdminEmailRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'adminEmails');
  }
}

export async function addAdminEmailRecord(
  email: string,
  role: StaffRole,
  currentUser: User
): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!FIELD_PATTERNS.emailId.test(cleanEmail) || cleanEmail.length > FIELD_LIMITS.emailMax) {
    throw new Error('Enter a valid email address.');
  }
  if (cleanEmail === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('That email is already the primary store owner.');
  }
  try {
    await setDoc(doc(db, 'adminEmails', cleanEmail), {
      email: cleanEmail,
      role,
      addedBy: currentUser.uid,
      addedByEmail: (currentUser.email || '').slice(0, FIELD_LIMITS.emailMax),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `adminEmails/${cleanEmail}`);
  }
}

export async function updateAdminEmailRole(email: string, role: StaffRole): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  try {
    await updateDoc(doc(db, 'adminEmails', cleanEmail), { role });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `adminEmails/${cleanEmail}`);
  }
}

export async function removeAdminEmailRecord(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  try {
    await deleteDoc(doc(db, 'adminEmails', cleanEmail));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `adminEmails/${cleanEmail}`);
  }
}

export async function addAdminRecord(
  uid: string,
  email: string,
  role: StaffRole,
  currentUser: User
): Promise<void> {
  const cleanUid = uid.trim();
  const cleanEmail = email.trim().toLowerCase();
  if (!FIELD_PATTERNS.id.test(cleanUid)) {
    throw new Error('UID must contain only letters, numbers, hyphens, or underscores.');
  }
  if (!cleanEmail.includes('@') || cleanEmail.length > FIELD_LIMITS.emailMax) {
    throw new Error('Enter a valid email address.');
  }
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: cleanEmail,
      role,
      addedBy: currentUser.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${cleanUid}`);
  }
}

export async function updateAdminRole(uid: string, role: StaffRole): Promise<void> {
  try {
    await updateDoc(doc(db, 'admins', uid), { role });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `admins/${uid}`);
  }
}

export async function removeAdminRecord(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${uid}`);
  }
}
