import { auth } from '../firebase.ts';

export function getReadableErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  if (!error) return fallback;
  const raw = error instanceof Error ? error.message : String(error);
  if (!raw) return fallback;

  let parsedError: {
    error?: unknown;
    path?: unknown;
    operationType?: unknown;
    authInfo?: { email?: unknown; emailVerified?: unknown; userId?: unknown };
  } | null = null;
  try {
    const parsed = JSON.parse(raw) as {
      error?: unknown;
      path?: unknown;
      operationType?: unknown;
      authInfo?: { email?: unknown; emailVerified?: unknown; userId?: unknown };
    };
    if (parsed && typeof parsed === 'object') {
      parsedError = parsed;
    }
  } catch {
    // Plain error message
  }

  const effectiveMessage =
    typeof parsedError?.error === 'string' && parsedError.error.trim()
      ? parsedError.error.trim()
      : raw;
  const targetPath =
    typeof parsedError?.path === 'string' && parsedError.path.trim()
      ? parsedError.path.trim()
      : '';
  const emailVerified = parsedError?.authInfo?.emailVerified;
  const authEmail =
    typeof parsedError?.authInfo?.email === 'string' && parsedError.authInfo.email.trim()
      ? parsedError.authInfo.email.trim()
      : '';

  if (effectiveMessage.includes('UNIQUE constraint failed')) {
    return 'A record with that identifier already exists.';
  }
  if (effectiveMessage.includes('FOREIGN KEY constraint failed')) {
    return 'Referenced record was not found.';
  }
  if (effectiveMessage.includes('not a database') || effectiveMessage.includes('file is not a database')) {
    return 'That file is not a valid SQLite database (.sqlite / .db).';
  }
  if (effectiveMessage.includes('QuotaExceededError')) {
    return 'Browser storage is full. Export a backup and clear unused downloads.';
  }
  if (effectiveMessage.includes('auth/popup-closed-by-user') || effectiveMessage.includes('auth/cancelled-popup-request')) {
    return 'Google sign-in window was closed before finishing.';
  }
  if (effectiveMessage.includes('auth/popup-blocked')) {
    return 'Pop-up was blocked by your browser. Allow pop-ups for this site and try again.';
  }
  if (effectiveMessage.includes('auth/unauthorized-domain')) {
    return 'Google sign-in is not yet authorized on this domain. Add it in Firebase Console or sign in with email below.';
  }
  if (effectiveMessage.includes('auth/invalid-credential') || effectiveMessage.includes('auth/wrong-password')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (effectiveMessage.includes('auth/user-not-found')) {
    return 'No account found for that email. Create an account first.';
  }
  if (effectiveMessage.includes('auth/email-already-in-use')) {
    return 'An account with that email already exists. Switch to Sign in.';
  }
  if (effectiveMessage.includes('auth/weak-password')) {
    return 'Password must be at least 6 characters long.';
  }
  if (effectiveMessage.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (effectiveMessage.includes('auth/too-many-requests')) {
    return 'Too many failed attempts. Please wait a minute and try again.';
  }
  if (effectiveMessage.includes('auth/user-disabled')) {
    return 'This account has been disabled. Contact the store administrator.';
  }
  if (effectiveMessage.includes('auth/operation-not-allowed')) {
    return 'This sign-in method is currently disabled in Firebase Console.';
  }
  if (
    effectiveMessage.startsWith('Store denied write on ') ||
    effectiveMessage.startsWith('Store rejected app fields ')
  ) {
    return effectiveMessage;
  }
  if (
    effectiveMessage.includes('Missing or insufficient permissions') ||
    effectiveMessage.includes('permission-denied')
  ) {
    if (emailVerified === false) {
      return `Your email address${authEmail ? ` (${authEmail})` : ''} is not verified yet. Open the verification link in your inbox, then click Refresh status (or sign out and back in) before publishing.`;
    }
    const resolvedEmail = authEmail || auth?.currentUser?.email || '';
    const errCode =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    const pathHint = targetPath ? ` (${targetPath})` : '';
    const accountHint = resolvedEmail ? ` Signed in as ${resolvedEmail}.` : '';
    const detailHint = !targetPath
      ? ` [err=${effectiveMessage.slice(0, 140)}${errCode ? `, code=${errCode}` : ''}]`
      : '';
    return `Permission denied by the store server${pathHint}.${accountHint}${detailHint} Make sure your account has Owner, Admin, or Approved Developer access and try Refresh status or sign out and back in.`;
  }
  if (
    effectiveMessage.includes('offline') ||
    effectiveMessage.includes('Failed to fetch') ||
    effectiveMessage.includes('auth/network-request-failed')
  ) {
    return 'You appear to be offline or the resource could not be reached.';
  }
  return effectiveMessage;
}
