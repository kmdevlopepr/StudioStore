import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { isMobileAppEnvironment } from './utils/mobileFilePicker.ts';
import {
  hasNativeGoogleSignIn,
  requestNativeGoogleSignIn,
} from './utils/nativeInstalledApps.ts';

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let firestoreDb: Firestore | null = null;

try {
  firebaseApp = initializeApp(firebaseConfig);
  firebaseAuth = getAuth(firebaseApp);
  const databaseId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;
  firestoreDb = databaseId ? getFirestore(firebaseApp, databaseId) : getFirestore(firebaseApp);
  getRedirectResult(firebaseAuth)
    .then((result) => {
      if (result) {
        const cred = GoogleAuthProvider.credentialFromResult(result);
        if (cred?.accessToken) {
          cachedDriveAccessToken = cred.accessToken;
        }
      }
    })
    .catch(() => {});
} catch (err) {
  console.warn('Firebase initialization deferred:', err);
}

export const auth = firebaseAuth;
export const db = firestoreDb;
export const googleOAuthClientId =
  (firebaseConfig as { oAuthClientId?: string }).oAuthClientId || '';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const googleDriveProvider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  googleDriveProvider.addScope(scope);
}
googleDriveProvider.setCustomParameters({ prompt: 'consent select_account' });

// In-memory cache ONLY (never stored in localStorage/sessionStorage per workspace security rules).
let cachedDriveAccessToken: string | null = null;
let isConnectingDrive = false;

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function hasDriveAccessToken(): boolean {
  return Boolean(cachedDriveAccessToken);
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined' && navigator.onLine) {
  testConnection().catch(() => {});
}

export function getReadableErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  if (!error) return fallback;
  const raw = error instanceof Error ? error.message : String(error);
  if (!raw) return fallback;
  if (raw.includes('popup-closed-by-user') || raw.includes('cancelled-popup-request')) {
    return 'Google sign-in window was closed before finishing.';
  }
  if (raw.includes('popup-blocked')) {
    return 'Pop-up was blocked by your browser. Allow pop-ups for this site and try again.';
  }
  if (raw.includes('unauthorized-domain')) {
    return 'Google sign-in is temporarily unavailable here. Please sign in with email below.';
  }
  if (raw.includes('the client is offline') || raw.includes('network-request-failed')) {
    return 'You appear to be offline. Reconnect and try again.';
  }
  return raw;
}

export function isCapacitorAndroidShell(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    StudioStoreNative?: unknown;
    BuildShelfNative?: unknown;
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  if (win.Capacitor?.isNativePlatform?.()) return true;
  if (win.StudioStoreNative || win.BuildShelfNative) return true;
  return (
    window.location.hostname === 'localhost' &&
    /; wv\)/i.test(navigator.userAgent || '')
  );
}

export async function signInWithGoogle(): Promise<User> {
  if (!firebaseAuth) {
    throw new Error('Google Sign-In is unavailable in this session. Use email sign-in below.');
  }

  if (isCapacitorAndroidShell()) {
    if (!hasNativeGoogleSignIn()) {
      throw new Error(
        'Google Sign-In is unavailable in this app build. Please sign in with email below.'
      );
    }
    if (!googleOAuthClientId) {
      throw new Error(
        'Google Sign-In is not configured right now. Please sign in with email below.'
      );
    }
    const nativeRes = await requestNativeGoogleSignIn(googleOAuthClientId);
    if (nativeRes.error) {
      throw new Error(nativeRes.error);
    }
    if (!nativeRes.idToken) {
      throw new Error('Google Sign-In was cancelled or did not return an ID token.');
    }
    const credential = GoogleAuthProvider.credential(nativeRes.idToken);
    const result = await signInWithCredential(firebaseAuth, credential);
    return result.user;
  }

  const isStandaloneShell =
    isMobileAppEnvironment() &&
    (window.matchMedia?.('(display-mode: standalone)')?.matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      /; wv\)/i.test(navigator.userAgent || ''));

  if (isStandaloneShell) {
    await signInWithRedirect(firebaseAuth, googleProvider);
    throw new Error('Redirecting to Google Sign-In…');
  }

  try {
    const result = await signInWithPopup(firebaseAuth, googleProvider);
    return result.user;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes('popup-blocked') ||
      msg.includes('operation-not-supported-in-this-environment')
    ) {
      await signInWithRedirect(firebaseAuth, googleProvider);
      throw new Error('Redirecting to Google Sign-In…');
    }
    throw err;
  }
}

export async function connectGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  if (!firebaseAuth) {
    throw new Error(
      'Google Drive upload is unavailable in this session. Paste a public Google Drive APK link instead.'
    );
  }
  isConnectingDrive = true;
  try {
    const result = await signInWithPopup(firebaseAuth, googleDriveProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google Drive did not return upload permission. Please allow Drive access in the pop-up or paste a shared Google Drive link.'
      );
    }
    cachedDriveAccessToken = credential.accessToken;
    return { user: result.user, accessToken: credential.accessToken };
  } catch (err) {
    if (isCapacitorAndroidShell()) {
      throw new Error(
        'Google Drive browser pop-up is unavailable inside the Android app shell. Upload from the web studio or paste a public Google Drive APK share link below.'
      );
    }
    throw err;
  } finally {
    isConnectingDrive = false;
  }
}

export async function signOutUser(): Promise<void> {
  cachedDriveAccessToken = null;
  if (!firebaseAuth) return;
  await firebaseSignOut(firebaseAuth);
}

export function onFirebaseAuthChanged(callback: (user: User | null) => void): () => void {
  if (!firebaseAuth) {
    cachedDriveAccessToken = null;
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(firebaseAuth, (user) => {
    if (!user && !isConnectingDrive) {
      cachedDriveAccessToken = null;
    }
    callback(user);
  });
}
