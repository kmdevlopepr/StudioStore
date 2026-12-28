import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';
import { isMobileAppEnvironment } from './utils/mobileFilePicker.ts';

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;

try {
  firebaseApp = initializeApp(firebaseConfig);
  firebaseAuth = getAuth(firebaseApp);
  getRedirectResult(firebaseAuth).catch(() => {});
} catch (err) {
  console.warn('Firebase Auth initialization deferred:', err);
}

export const auth = firebaseAuth;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export async function signInWithGoogle(): Promise<User> {
  if (!firebaseAuth) {
    throw new Error('Google Sign-In is unavailable in this session. Use email sign-in below.');
  }
  if (isCapacitorAndroidShell()) {
    throw new Error(
      'Google Sign-In in the standalone Android APK requires registering com.kmstudio.store with your SHA-1 fingerprint in Firebase Console (web OAuth redirects from https://localhost return Google Error 400). Please sign in with email and password below.'
    );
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
