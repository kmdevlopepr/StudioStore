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
  if (raw.includes('offline') || raw.includes('Failed to fetch')) {
    return 'You appear to be offline or the resource could not be reached.';
  }
  return raw;
}
