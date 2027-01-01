/**
 * Helpers for promotional offer countdowns, expiration checks, and admin presets.
 */

export function isOfferExpired(
  offer: { endsAt?: string | null } | null | undefined,
  nowMs = Date.now()
): boolean {
  const raw = (offer?.endsAt || '').trim();
  if (!raw) return false;
  const endMs = new Date(raw).getTime();
  if (!Number.isFinite(endMs)) return false;
  return endMs <= nowMs;
}

export function formatDurationRemaining(
  endsAtIso: string | null | undefined,
  nowMs = Date.now(),
  lang: 'en' | 'ar' = 'en'
): { expired: boolean; label: string; urgent: boolean; hasDeadline: boolean } {
  const raw = (endsAtIso || '').trim();
  if (!raw) {
    return {
      expired: false,
      label: '',
      urgent: false,
      hasDeadline: false,
    };
  }
  const endMs = new Date(raw).getTime();
  if (!Number.isFinite(endMs)) {
    return {
      expired: false,
      label: '',
      urgent: false,
      hasDeadline: false,
    };
  }

  const diffMs = endMs - nowMs;
  if (diffMs <= 0) {
    return {
      expired: true,
      label: lang === 'ar' ? 'انتهى العرض' : 'Expired',
      urgent: false,
      hasDeadline: true,
    };
  }

  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const urgent = diffMs < 86_400_000;

  if (lang === 'ar') {
    if (days > 0) {
      return {
        expired: false,
        label: `ينتهي خلال ${days}ي ${hours}س`,
        urgent,
        hasDeadline: true,
      };
    }
    if (hours > 0) {
      return {
        expired: false,
        label: `ينتهي خلال ${hours}س ${mins}د`,
        urgent: true,
        hasDeadline: true,
      };
    }
    return {
      expired: false,
      label: `ينتهي خلال ${mins}د ${secs}ث`,
      urgent: true,
      hasDeadline: true,
    };
  }

  if (days > 0) {
    return {
      expired: false,
      label: `Ends in ${days}d ${hours}h`,
      urgent,
      hasDeadline: true,
    };
  }
  if (hours > 0) {
    return {
      expired: false,
      label: `Ends in ${hours}h ${mins}m`,
      urgent: true,
      hasDeadline: true,
    };
  }
  return {
    expired: false,
    label: `Ends in ${mins}m ${secs}s`,
    urgent: true,
    hasDeadline: true,
  };
}

export function getNextDailyResetIso(nowMs = Date.now()): string {
  const next = new Date(nowMs);
  next.setHours(24, 0, 0, 0);
  return next.toISOString();
}

export function computeEndsAtPreset(hours: number, nowMs = Date.now()): string {
  const safeHours = Math.max(1, hours);
  return new Date(nowMs + safeHours * 3600_000).toISOString();
}

export function formatOfferEndsLabel(endsAtIso: string): string {
  const d = new Date(endsAtIso);
  if (Number.isNaN(d.getTime())) return '';
  return `Ends ${d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`;
}

export function toDatetimeLocalValue(iso: string | undefined): string {
  const raw = (iso || '').trim();
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}
