export function getReadableErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  if (!error) return fallback;
  const raw = error instanceof Error ? error.message : String(error);
  if (!raw) return fallback;

  try {
    const parsed = JSON.parse(raw) as { error?: unknown };
    if (typeof parsed?.error === 'string' && parsed.error.trim()) {
      return parsed.error.trim();
    }
  } catch {
    // Plain error message
  }

  if (raw.includes('UNIQUE constraint failed')) {
    return 'A record with that identifier already exists.';
  }
  if (raw.includes('FOREIGN KEY constraint failed')) {
    return 'Referenced record was not found.';
  }
  if (raw.includes('not a database') || raw.includes('file is not a database')) {
    return 'That file is not a valid SQLite database (.sqlite / .db).';
  }
  if (raw.includes('QuotaExceededError')) {
    return 'Browser storage is full. Export a backup and clear unused downloads.';
  }
  if (raw.includes('auth/popup-closed-by-user') || raw.includes('auth/cancelled-popup-request')) {
    return 'Google sign-in window was closed before finishing.';
  }
  if (raw.includes('auth/popup-blocked')) {
    return 'Pop-up was blocked by your browser. Allow pop-ups for this site and try again.';
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return 'Google sign-in is not yet authorized on this domain. Add it in Firebase Console or sign in with email below.';
  }
  if (raw.includes('offline') || raw.includes('Failed to fetch') || raw.includes('auth/network-request-failed')) {
    return 'You appear to be offline or the resource could not be reached.';
  }
  return raw;
}
