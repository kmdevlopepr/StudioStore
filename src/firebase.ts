import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;

try {
  firebaseApp = initializeApp(firebaseConfig);
  firebaseAuth = getAuth(firebaseApp);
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

export async function signInWithGoogle(): Promise<User> {
  if (!firebaseAuth) {
    throw new Error('Google Sign-In is unavailable in this browser session. Use email sign-in below.');
  }
  const result = await signInWithPopup(firebaseAuth, googleProvider);
  return result.user;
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
