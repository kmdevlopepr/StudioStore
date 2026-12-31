import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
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
  try {
    firestoreDb = initializeFirestore(
      firebaseApp,
      {
        experimentalAutoDetectLongPolling: true,
      },
      databaseId
    );
  } catch {
    firestoreDb = databaseId ? getFirestore(firebaseApp, databaseId) : getFirestore(firebaseApp);
  }
  getRedirectResult(firebaseAuth)
    .then((res) => {
      if (res) {
        const cred = GoogleAuthProvider.credentialFromResult(res);
        if (cred?.accessToken) {
          setDriveAccessToken(cred.accessToken);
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

export const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

export const googleProvider = new GoogleAuthProvider();
GOOGLE_DRIVE_SCOPES.forEach((scope) => googleProvider.addScope(scope));
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const googleDriveProvider = new GoogleAuthProvider();
GOOGLE_DRIVE_SCOPES.forEach((scope) => googleDriveProvider.addScope(scope));
googleDriveProvider.setCustomParameters({ prompt: 'select_account' });

const DRIVE_SESSION_KEY = 'studiostore-drive-session-v1';
const DRIVE_HINT_KEY = 'studiostore-drive-hint-v1';
const DRIVE_TOKEN_LIFETIME_MS = 50 * 60 * 1000; // Refresh proactively before Google's 60-min expiry

let cachedDriveAccessToken: string | null = null;
let cachedDriveExpiresAt = 0;
const driveTokenListeners = new Set<(connected: boolean) => void>();

function loadPersistedDriveToken(): { token: string; expiresAt: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(DRIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: unknown; expiresAt?: unknown };
    if (
      typeof parsed.token === 'string' &&
      parsed.token.length > 10 &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > Date.now() + 60_000
    ) {
      return { token: parsed.token, expiresAt: parsed.expiresAt };
    }
    sessionStorage.removeItem(DRIVE_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
  return null;
}

const initialDriveSession = loadPersistedDriveToken();
if (initialDriveSession) {
  cachedDriveAccessToken = initialDriveSession.token;
  cachedDriveExpiresAt = initialDriveSession.expiresAt;
}

function getSavedDriveHint(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (localStorage.getItem(DRIVE_HINT_KEY) || '').trim();
  } catch {
    return '';
  }
}

function saveDriveHint(email?: string | null): void {
  if (typeof window === 'undefined' || !email) return;
  try {
    localStorage.setItem(DRIVE_HINT_KEY, email.trim().toLowerCase());
  } catch {
    // Ignore storage errors
  }
}

function clearDriveHint(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(DRIVE_HINT_KEY);
  } catch {
    // Ignore
  }
}

function notifyDriveTokenListeners() {
  const connected = Boolean(getDriveAccessToken());
  driveTokenListeners.forEach((listener) => {
    try {
      listener(connected);
    } catch {
      // Ignore listener errors
    }
  });
}

export function setDriveAccessToken(
  token: string | null,
  expiresInSeconds = 3500,
  accountEmail?: string | null
): void {
  if (token) {
    const ttlMs = Math.max(120_000, Math.min(expiresInSeconds * 1000 - 120_000, DRIVE_TOKEN_LIFETIME_MS));
    cachedDriveAccessToken = token;
    cachedDriveExpiresAt = Date.now() + ttlMs;
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(
          DRIVE_SESSION_KEY,
          JSON.stringify({ token, expiresAt: cachedDriveExpiresAt })
        );
      } catch {
        // Ignore storage quota errors
      }
    }
    saveDriveHint(accountEmail || firebaseAuth?.currentUser?.email);
  } else {
    cachedDriveAccessToken = null;
    cachedDriveExpiresAt = 0;
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem(DRIVE_SESSION_KEY);
      } catch {
        // Ignore
      }
    }
  }
  notifyDriveTokenListeners();
}

export function getDriveAccessToken(): string | null {
  if (cachedDriveAccessToken && cachedDriveExpiresAt > Date.now() + 30_000) {
    return cachedDriveAccessToken;
  }
  const persisted = loadPersistedDriveToken();
  if (persisted) {
    cachedDriveAccessToken = persisted.token;
    cachedDriveExpiresAt = persisted.expiresAt;
    return cachedDriveAccessToken;
  }
  if (cachedDriveAccessToken !== null) {
    cachedDriveAccessToken = null;
    cachedDriveExpiresAt = 0;
  }
  return null;
}

export function hasDriveAccessToken(): boolean {
  return Boolean(getDriveAccessToken());
}

export function clearDriveAccessToken(clearHint = false): void {
  const hadToken = cachedDriveAccessToken !== null;
  cachedDriveAccessToken = null;
  cachedDriveExpiresAt = 0;
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.removeItem(DRIVE_SESSION_KEY);
    } catch {
      // Ignore
    }
  }
  if (clearHint) {
    clearDriveHint();
  }
  if (hadToken) {
    notifyDriveTokenListeners();
  }
}

export function subscribeDriveConnection(listener: (connected: boolean) => void): () => void {
  driveTokenListeners.add(listener);
  listener(Boolean(getDriveAccessToken()));
  return () => {
    driveTokenListeners.delete(listener);
  };
}

let gisScriptPromise: Promise<boolean> | null = null;

function loadGoogleIdentityServices(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }
  const win = window as unknown as {
    google?: { accounts?: { oauth2?: { initTokenClient?: unknown } } };
  };
  if (win.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve(true);
  }
  if (gisScriptPromise) return gisScriptPromise;

  gisScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      window.setTimeout(() => {
        resolve(Boolean(win.google?.accounts?.oauth2?.initTokenClient));
      }, 600);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    const timer = window.setTimeout(() => resolve(false), 5000);
    script.onload = () => {
      window.clearTimeout(timer);
      resolve(Boolean(win.google?.accounts?.oauth2?.initTokenClient));
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    document.head.appendChild(script);
  });
  return gisScriptPromise;
}

let inflightSilentDrivePromise: Promise<string | null> | null = null;

export async function ensureSilentDriveToken(): Promise<string | null> {
  const existing = getDriveAccessToken();
  if (existing) return existing;
  if (!googleOAuthClientId || typeof window === 'undefined') return null;

  const hint = (firebaseAuth?.currentUser?.email || getSavedDriveHint() || '').trim();
  if (!hint) return null;

  if (inflightSilentDrivePromise) return inflightSilentDrivePromise;

  inflightSilentDrivePromise = (async () => {
    const loaded = await loadGoogleIdentityServices();
    if (!loaded) return null;

    type GisTokenResponse = {
      access_token?: string;
      expires_in?: number;
      error?: string;
    };
    const oauth2 = (
      window as unknown as {
        google?: {
          accounts?: {
            oauth2?: {
              initTokenClient?: (cfg: {
                client_id: string;
                scope: string;
                prompt?: string;
                hint?: string;
                callback: (resp: GisTokenResponse) => void;
                error_callback?: () => void;
              }) => { requestAccessToken: (override?: { prompt?: string; hint?: string }) => void };
            };
          };
        };
      }
    ).google?.accounts?.oauth2;

    const initTokenClient = oauth2?.initTokenClient;
    if (!initTokenClient) return null;

    return await new Promise<string | null>((resolve) => {
      let done = false;
      const finish = (tok: string | null) => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        resolve(tok);
      };
      const timer = window.setTimeout(() => finish(null), 4500);
      try {
        const client = initTokenClient({
          client_id: googleOAuthClientId,
          scope: GOOGLE_DRIVE_SCOPES.join(' '),
          prompt: '',
          hint,
          callback: (resp) => {
            if (resp?.access_token && !resp.error) {
              setDriveAccessToken(resp.access_token, resp.expires_in || 3500, hint);
              finish(resp.access_token);
            } else {
              finish(null);
            }
          },
          error_callback: () => finish(null),
        });
        client.requestAccessToken({ prompt: '', hint });
      } catch {
        finish(null);
      }
    });
  })().finally(() => {
    inflightSilentDrivePromise = null;
  });

  return inflightSilentDrivePromise;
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

async function testConnection(attempt = 1) {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      if (attempt < 2 && typeof window !== 'undefined' && navigator.onLine) {
        window.setTimeout(() => {
          testConnection(attempt + 1).catch(() => {});
        }, 1500);
        return;
      }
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
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (raw.includes('auth/user-not-found')) {
    return 'No account found for that email. Create an account first.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account with that email already exists. Switch to Sign in.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Password must be at least 6 characters long.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Too many failed attempts. Please wait a minute and try again.';
  }
  if (raw.includes('auth/user-disabled')) {
    return 'This account has been disabled. Contact the store administrator.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'This sign-in method is currently disabled in Firebase Console.';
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

export async function registerWithEmailPassword(
  email: string,
  password: string,
  displayName?: string
): Promise<User> {
  if (!firebaseAuth) {
    throw new Error('Authentication is unavailable right now. Please try again.');
  }
  const cleanEmail = email.trim().toLowerCase();
  const res = await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, password);
  if (displayName?.trim()) {
    try {
      await updateProfile(res.user, { displayName: displayName.trim() });
    } catch {
      // Non-critical profile update
    }
  }
  try {
    await sendEmailVerification(res.user);
  } catch (err) {
    console.warn('Could not send initial verification email:', err);
  }
  return res.user;
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<User> {
  if (!firebaseAuth) {
    throw new Error('Authentication is unavailable right now. Please try again.');
  }
  const cleanEmail = email.trim().toLowerCase();
  const res = await signInWithEmailAndPassword(firebaseAuth, cleanEmail, password);
  return res.user;
}

export async function sendAccountVerificationEmail(): Promise<void> {
  if (!firebaseAuth?.currentUser) {
    throw new Error('Sign in to your account first.');
  }
  await sendEmailVerification(firebaseAuth.currentUser);
}

export async function sendPasswordReset(email: string): Promise<void> {
  if (!firebaseAuth) {
    throw new Error('Authentication is unavailable right now. Please try again.');
  }
  await sendPasswordResetEmail(firebaseAuth, email.trim().toLowerCase());
}

export async function reloadFirebaseUser(): Promise<User | null> {
  if (!firebaseAuth?.currentUser) return null;
  await reload(firebaseAuth.currentUser);
  if (firebaseAuth.currentUser.emailVerified) {
    try {
      await firebaseAuth.currentUser.getIdToken(true);
    } catch {
      // Non-fatal token refresh attempt
    }
  }
  return firebaseAuth.currentUser;
}

export async function signInWithGoogle(): Promise<User> {
  if (!firebaseAuth) {
    throw new Error('Google Sign-In is unavailable in this session. Use email sign-in below.');
  }

  if (isCapacitorAndroidShell()) {
    if (!hasNativeGoogleSignIn()) {
      // Fallback to web popup directly
      try {
        const result = await signInWithPopup(firebaseAuth, googleProvider);
        const cred = GoogleAuthProvider.credentialFromResult(result);
        if (cred?.accessToken) setDriveAccessToken(cred.accessToken);
        return result.user;
      } catch (err) {
        throw new Error(
          getReadableErrorMessage(
            err,
            'Google Sign-In is unavailable on this app build. Please sign in with email below.'
          )
        );
      }
    }
    if (!googleOAuthClientId) {
      throw new Error(
        'Google Sign-In is not configured right now. Please sign in with email below.'
      );
    }
    const nativeRes = await requestNativeGoogleSignIn(googleOAuthClientId);
    if (nativeRes.error) {
      // If code is 10 (DEVELOPER_ERROR) or Play Services configuration issue, fall back to Web popup
      if (
        nativeRes.code === 10 ||
        nativeRes.error.includes('unavailable on this app build') ||
        nativeRes.error.includes('DEVELOPER_ERROR')
      ) {
        console.warn('Native Play Services reported code 10; attempting in-app browser Google Sign-In fallback...');
        try {
          const result = await signInWithPopup(firebaseAuth, googleProvider);
          const cred = GoogleAuthProvider.credentialFromResult(result);
          if (cred?.accessToken) setDriveAccessToken(cred.accessToken);
          return result.user;
        } catch (popupErr) {
          const pMsg = popupErr instanceof Error ? popupErr.message : String(popupErr);
          if (pMsg.includes('popup-blocked')) {
            throw new Error('Sign-in window was blocked. Please sign in with email below.');
          }
          throw new Error('Google Sign-In is unavailable on this app build. Please sign in with email below.');
        }
      }
      throw new Error(nativeRes.error);
    }
    if (!nativeRes.idToken) {
      throw new Error('Google Sign-In was cancelled or did not return an ID token.');
    }
    const credential = GoogleAuthProvider.credential(nativeRes.idToken);
    const result = await signInWithCredential(firebaseAuth, credential);
    return result.user;
  }

  try {
    const result = await signInWithPopup(firebaseAuth, googleProvider);
    const cred = GoogleAuthProvider.credentialFromResult(result);
    if (cred?.accessToken) setDriveAccessToken(cred.accessToken);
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

export async function connectGoogleDrive(options?: {
  forcePrompt?: boolean;
}): Promise<{ user: User | null; accessToken: string }> {
  if (!firebaseAuth) {
    throw new Error('Google Drive sign-in is unavailable in this session.');
  }
  if (!options?.forcePrompt) {
    const silentToken = await ensureSilentDriveToken();
    if (silentToken) {
      return { user: firebaseAuth.currentUser, accessToken: silentToken };
    }
  }
  const emailHint = firebaseAuth.currentUser?.email || getSavedDriveHint();
  const provider = new GoogleAuthProvider();
  GOOGLE_DRIVE_SCOPES.forEach((scope) => provider.addScope(scope));
  provider.setCustomParameters(
    emailHint
      ? { login_hint: emailHint }
      : { prompt: 'select_account' }
  );
  const result = await signInWithPopup(firebaseAuth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Google Drive permission was not granted. Please try again and allow Drive access.');
  }
  setDriveAccessToken(credential.accessToken, 3500, result.user?.email || emailHint);
  return { user: result.user, accessToken: credential.accessToken };
}

export async function signOutUser(): Promise<void> {
  clearDriveAccessToken(true);
  if (!firebaseAuth) return;
  await firebaseSignOut(firebaseAuth);
}

export function onFirebaseAuthChanged(callback: (user: User | null) => void): () => void {
  if (!firebaseAuth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(firebaseAuth, (user) => {
    if (!user) {
      clearDriveAccessToken();
    }
    callback(user);
  });
}
