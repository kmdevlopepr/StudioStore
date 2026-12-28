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
  getRedirectResult(firebaseAuth).catch(() => {});
} catch (err) {
  console.warn('Firebase initialization deferred:', err);
}

export const auth = firebaseAuth;
export const db = firestoreDb;
export const googleOAuthClientId =
  (firebaseConfig as { oAuthClientId?: string }).oAuthClientId || '';

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
    return 'Google sign-in is not yet authorized on this domain. Add it in Firebase Console or sign in with email below.';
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

export interface GoogleSignInOptions {
  useNativeSha1?: boolean;
}

export interface GoogleAuthError extends Error {
  sha1?: string;
  code?: number;
  sha1Disabled?: boolean;
}

export async function signInWithGoogle(options?: GoogleSignInOptions): Promise<User> {
  if (!firebaseAuth) {
    throw new Error('Google Sign-In is unavailable in this session. Use email sign-in below.');
  }

  // Standalone Android APK: use the real native Google Sign-In bridge when SHA-1
  // fingerprint verification is enabled, or skip cleanly when the user toggles it off.
  if (isCapacitorAndroidShell()) {
    const useNativeSha1 = options?.useNativeSha1 !== false;
    if (!useNativeSha1) {
      const err: GoogleAuthError = new Error(
        'Native APK SHA-1 fingerprint check is turned OFF. Use Email & Password below or open the web app in your browser to sign in with Google.'
      );
      err.sha1Disabled = true;
      throw err;
    }
    if (!hasNativeGoogleSignIn()) {
      throw new Error(
        'Install the latest KM Studio Store APK update to enable native Google Sign-In, or sign in with email below.'
      );
    }
    if (!googleOAuthClientId) {
      throw new Error(
        'Google OAuth client ID is missing from configuration. Please sign in with email below.'
      );
    }
    const nativeRes = await requestNativeGoogleSignIn(googleOAuthClientId);
    if (nativeRes.error) {
      const err: GoogleAuthError = new Error(nativeRes.error);
      if (nativeRes.sha1) err.sha1 = nativeRes.sha1;
      if (typeof nativeRes.code === 'number') err.code = nativeRes.code;
      throw err;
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

export async function signOutUser(): Promise<void> {
  if (!firebaseAuth) return;
  await firebaseSignOut(firebaseAuth);
}

export function onFirebaseAuthChanged(callback: (user: User | null) => void): () => void {
  if (!firebaseAuth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(firebaseAuth, callback);
}
