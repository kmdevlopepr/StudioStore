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

interface GisTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    hint?: string;
    callback: (response: GisTokenResponse) => void;
    error_callback?: (error: { type?: string; message?: string }) => void;
  }) => GisTokenClient;
}

let gisLoadPromise: Promise<GoogleAccountsOAuth2 | null> | null = null;

function loadGoogleIdentityOAuth2(): Promise<GoogleAccountsOAuth2 | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const existing = (window as unknown as { google?: { accounts?: { oauth2?: GoogleAccountsOAuth2 } } })
    .google?.accounts?.oauth2;
  if (existing) return Promise.resolve(existing);
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    const timeout = window.setTimeout(() => {
      resolve(null);
    }, 6000);
    script.onload = () => {
      window.clearTimeout(timeout);
      const oauth2 = (window as unknown as { google?: { accounts?: { oauth2?: GoogleAccountsOAuth2 } } })
        .google?.accounts?.oauth2;
      resolve(oauth2 || null);
    };
    script.onerror = () => {
      window.clearTimeout(timeout);
      gisLoadPromise = null;
      resolve(null);
    };
    document.head.appendChild(script);
  });
  return gisLoadPromise;
}

function requestDriveTokenViaGis(oauth2: GoogleAccountsOAuth2, hint?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      const client = oauth2.initTokenClient({
        client_id: googleOAuthClientId,
        scope: SCOPES.join(' '),
        hint: hint || undefined,
        callback: (response) => {
          if (response.error) {
            reject(
              new Error(
                response.error_description ||
                  (response.error === 'access_denied'
                    ? 'Google Drive permission was denied. Allow Drive access and try again.'
                    : `Google Drive authorization failed (${response.error}).`)
              )
            );
            return;
          }
          if (!response.access_token) {
            reject(new Error('Google Drive did not return an upload access token.'));
            return;
          }
          resolve(response.access_token);
        },
        error_callback: (err) => {
          const t = err?.type || '';
          if (t === 'popup_closed') {
            reject(new Error('Google Drive authorization window was closed before finishing.'));
          } else if (t === 'popup_failed_to_open') {
            reject(new Error('Pop-up was blocked by your browser. Allow pop-ups for this site and try again.'));
          } else {
            reject(new Error(err?.message || 'Google Drive pop-up could not open.'));
          }
        },
      });
      client.requestAccessToken({ prompt: 'consent' });
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Could not start Google Drive authorization.'));
    }
  });
}

export async function connectGoogleDrive(): Promise<{ user: User | null; accessToken: string }> {
  const currentUser = firebaseAuth?.currentUser || null;
  const isGoogleSignedIn = Boolean(
    currentUser?.providerData.some((p) => p.providerId === 'google.com')
  );

  // Prefer Google Identity Services token flow so email/password accounts never get signed out or replaced.
  if (googleOAuthClientId && !isCapacitorAndroidShell()) {
    const oauth2 = await loadGoogleIdentityOAuth2();
    if (oauth2) {
      isConnectingDrive = true;
      try {
        const token = await requestDriveTokenViaGis(oauth2, currentUser?.email || undefined);
        cachedDriveAccessToken = token;
        return { user: currentUser, accessToken: token };
      } catch (gisErr) {
        const msg = gisErr instanceof Error ? gisErr.message : String(gisErr);
        // Only fall back to Firebase popup when the user is already a Google user or signed out.
        if (
          msg.includes('closed before finishing') ||
          msg.includes('denied') ||
          msg.includes('blocked') ||
          (currentUser && !isGoogleSignedIn)
        ) {
          throw gisErr;
        }
      } finally {
        isConnectingDrive = false;
      }
    }
  }

  if (!firebaseAuth) {
    throw new Error(
      'Google Drive upload is unavailable in this session. Paste a public Google Drive APK link instead.'
    );
  }
  if (currentUser && !isGoogleSignedIn) {
    throw new Error(
      'Could not open Google Drive authorization for your email account. Allow pop-ups, check your connection, or paste a public Google Drive APK link below.'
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
