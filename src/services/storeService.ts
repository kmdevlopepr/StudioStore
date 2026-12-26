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
  FIELD_LIMITS,
  FIELD_PATTERNS,
  type AdminEmailRecord,
  type AdminRecord,
  type AppFormInput,
  type Release,
  type StaffAccess,
  type StaffRole,
  type StoreApp,
  type UserBookmark,
  type UserDownload,
} from '../types.ts';
import { SHOWCASE_APPS, SHOWCASE_RELEASES } from '../data/showcaseCatalog.ts';

function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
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
    return 'Developer/Author name is required (max 80 characters).';
  }
  if (!FIELD_PATTERNS.version.test(input.currentVersion.trim()) || input.currentVersion.trim().length > FIELD_LIMITS.versionMax) {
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
  if (!FIELD_PATTERNS.httpOrEmpty.test(input.coverUrl.trim())) {
    return 'Cover URL must be a valid https:// URL or built-in preset.';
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
    const displayName = sanitizeString(user.displayName || 'Store Member', FIELD_LIMITS.displayNameMax);
    const rawPhoto = user.photoURL || '';
    const photoURL = FIELD_PATTERNS.httpOrEmpty.test(rawPhoto) ? rawPhoto.slice(0, FIELD_LIMITS.urlMax) : '';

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

export async function fetchAppReleases(appId: string): Promise<Release[]> {
  const path = `apps/${appId}/releases`;
  try {
    const q = query(collection(db, path), limit(30));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as Release);
    return list.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveApp(
  input: AppFormInput,
  user: User,
  isEditing: boolean
): Promise<void> {
  const validationError = validateAppForm(input);
  if (validationError) throw new Error(validationError);

  const id = input.id.trim();
  const path = `apps/${id}`;
  const docRef = doc(db, 'apps', id);

  try {
    if (isEditing) {
      await updateDoc(docRef, {
        title: sanitizeString(input.title, FIELD_LIMITS.titleMax),
        tagline: sanitizeString(input.tagline, FIELD_LIMITS.taglineMax),
        description: sanitizeString(input.description, FIELD_LIMITS.descriptionMax),
        category: input.category,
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
        coverUrl: sanitizeString(input.coverUrl, FIELD_LIMITS.urlMax),
        coverPreset: sanitizeString(input.coverPreset || 'minimal-slate', 64),
        sha256: sanitizeString(input.sha256, FIELD_LIMITS.sha256Max),
        featured: Boolean(input.featured),
        status: input.status,
        changelog: sanitizeString(input.changelog, FIELD_LIMITS.changelogMax),
        packageName: sanitizeString(input.packageName, FIELD_LIMITS.packageNameMax),
        minAndroid: sanitizeString(input.minAndroid || 'Android 8.0+', FIELD_LIMITS.minAndroidMax),
        apkArch: sanitizeString(input.apkArch || 'universal', FIELD_LIMITS.apkArchMax),
        updatedAt: serverTimestamp(),
      });
    } else {
      const releaseId = `v-${input.currentVersion.trim().replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 48) || 'initial'}`;
      const batch = writeBatch(db);
      batch.set(docRef, {
        id,
        title: sanitizeString(input.title, FIELD_LIMITS.titleMax),
        tagline: sanitizeString(input.tagline, FIELD_LIMITS.taglineMax),
        description: sanitizeString(input.description, FIELD_LIMITS.descriptionMax),
        category: input.category,
        authorName: sanitizeString(input.authorName, FIELD_LIMITS.authorNameMax),
        ownerId: user.uid,
        currentVersion: sanitizeString(input.currentVersion, FIELD_LIMITS.versionMax),
        releaseDate: input.releaseDate.trim(),
        fileName: sanitizeString(input.fileName, FIELD_LIMITS.fileNameMax),
        fileSize: sanitizeString(input.fileSize, FIELD_LIMITS.fileSizeMax),
        fileSizeBytes: Math.max(0, Math.floor(input.fileSizeBytes || 0)),
        license: sanitizeString(input.license, FIELD_LIMITS.licenseMax),
        platforms: input.platforms.slice(0, 6),
        downloadUrl: sanitizeString(input.downloadUrl, FIELD_LIMITS.urlMax),
        githubRepoUrl: sanitizeString(input.githubRepoUrl, FIELD_LIMITS.urlMax),
        coverUrl: sanitizeString(input.coverUrl, FIELD_LIMITS.urlMax),
        coverPreset: sanitizeString(input.coverPreset || 'minimal-slate', 64),
        sha256: sanitizeString(input.sha256, FIELD_LIMITS.sha256Max),
        featured: Boolean(input.featured),
        status: input.status,
        downloadCount: 0,
        changelog: sanitizeString(input.changelog, FIELD_LIMITS.changelogMax),
        packageName: sanitizeString(input.packageName, FIELD_LIMITS.packageNameMax),
        minAndroid: sanitizeString(input.minAndroid || 'Android 8.0+', FIELD_LIMITS.minAndroidMax),
        apkArch: sanitizeString(input.apkArch || 'universal', FIELD_LIMITS.apkArchMax),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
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
    const batch = writeBatch(db);
    batch.set(doc(db, 'apps', app.id, 'releases', releaseId), {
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
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleAppStatus(app: StoreApp): Promise<void> {
  const path = `apps/${app.id}`;
  try {
    await updateDoc(doc(db, 'apps', app.id), {
      status: app.status === 'published' ? 'draft' : 'published',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStoreApp(appId: string): Promise<void> {
  const path = `apps/${appId}`;
  try {
    const releasesSnap = await getDocs(query(collection(db, 'apps', appId, 'releases'), limit(50)));
    const batch = writeBatch(db);
    releasesSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'apps', appId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordUserDownload(app: StoreApp, user: User): Promise<void> {
  if (app.isSamplePreview || !user.emailVerified) return;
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
  } catch (error) {
    console.warn('Download log skipped:', appPath, dlPath, error);
  }
}

export async function fetchUserLibrary(uid: string): Promise<{
  downloads: UserDownload[];
  bookmarks: UserBookmark[];
}> {
  try {
    const [dlSnap, bmSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'users', uid, 'downloads'), where('userId', '==', uid), limit(30))
      ),
      getDocs(
        query(collection(db, 'users', uid, 'bookmarks'), where('userId', '==', uid), limit(50))
      ),
    ]);
    return {
      downloads: dlSnap.docs.map((d) => d.data() as UserDownload).reverse(),
      bookmarks: bmSnap.docs.map((d) => d.data() as UserBookmark),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}`);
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
        sha256: app.sha256,
        featured: app.featured,
        status: 'published',
        downloadCount: 0,
        changelog: app.changelog,
        packageName: app.packageName || '',
        minAndroid: app.minAndroid || 'Android 8.0+',
        apkArch: app.apkArch || 'universal',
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
