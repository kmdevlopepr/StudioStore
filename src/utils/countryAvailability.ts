import type { CountryRuleMode, ListingCategoryId, StoreApp } from '../types.ts';
import { LISTING_CATEGORY_IDS } from '../types.ts';

export interface CountryOption {
  code: string;
  name: string;
  flag: string;
}

export const COMMON_COUNTRIES: CountryOption[] = [
  { code: 'DZ', name: 'Algeria', flag: '🇩🇿' },
  { code: 'MA', name: 'Morocco', flag: '🇲🇦' },
  { code: 'TN', name: 'Tunisia', flag: '🇹🇳' },
  { code: 'EG', name: 'Egypt', flag: '🇪🇬' },
  { code: 'LY', name: 'Libya', flag: '🇱🇾' },
  { code: 'SA', name: 'Saudi Arabia', flag: '🇸🇦' },
  { code: 'AE', name: 'United Arab Emirates', flag: '🇦🇪' },
  { code: 'QA', name: 'Qatar', flag: '🇶🇦' },
  { code: 'KW', name: 'Kuwait', flag: '🇰🇼' },
  { code: 'JO', name: 'Jordan', flag: '🇯🇴' },
  { code: 'LB', name: 'Lebanon', flag: '🇱🇧' },
  { code: 'IQ', name: 'Iraq', flag: '🇮🇶' },
  { code: 'TR', name: 'Turkey', flag: '🇹🇷' },
  { code: 'FR', name: 'France', flag: '🇫🇷' },
  { code: 'DE', name: 'Germany', flag: '🇩🇪' },
  { code: 'ES', name: 'Spain', flag: '🇪🇸' },
  { code: 'IT', name: 'Italy', flag: '🇮🇹' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧' },
  { code: 'NL', name: 'Netherlands', flag: '🇳🇱' },
  { code: 'BE', name: 'Belgium', flag: '🇧🇪' },
  { code: 'CH', name: 'Switzerland', flag: '🇨🇭' },
  { code: 'SE', name: 'Sweden', flag: '🇸🇪' },
  { code: 'PL', name: 'Poland', flag: '🇵🇱' },
  { code: 'US', name: 'United States', flag: '🇺🇸' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦' },
  { code: 'BR', name: 'Brazil', flag: '🇧🇷' },
  { code: 'MX', name: 'Mexico', flag: '🇲🇽' },
  { code: 'IN', name: 'India', flag: '🇮🇳' },
  { code: 'PK', name: 'Pakistan', flag: '🇵🇰' },
  { code: 'ID', name: 'Indonesia', flag: '🇮🇩' },
  { code: 'MY', name: 'Malaysia', flag: '🇲🇾' },
  { code: 'JP', name: 'Japan', flag: '🇯🇵' },
  { code: 'KR', name: 'South Korea', flag: '🇰🇷' },
  { code: 'CN', name: 'China', flag: '🇨🇳' },
  { code: 'AU', name: 'Australia', flag: '🇦🇺' },
  { code: 'RU', name: 'Russia', flag: '🇷🇺' },
  { code: 'ZA', name: 'South Africa', flag: '🇿🇦' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬' },
];

const COUNTRY_CACHE_KEY = 'buildshelf-detected-country-v1';
const COUNTRY_FAIL_KEY = 'buildshelf-detected-country-fail-v1';
const COUNTRY_CACHE_TTL_MS = 1000 * 60 * 60 * 24;
const COUNTRY_FAIL_COOLDOWN_MS = 1000 * 60 * 60;

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'Africa/Algiers': 'DZ',
  'Africa/Casablanca': 'MA',
  'Africa/Tunis': 'TN',
  'Africa/Cairo': 'EG',
  'Africa/Tripoli': 'LY',
  'Africa/Johannesburg': 'ZA',
  'Africa/Lagos': 'NG',
  'Asia/Riyadh': 'SA',
  'Asia/Dubai': 'AE',
  'Asia/Qatar': 'QA',
  'Asia/Kuwait': 'KW',
  'Asia/Amman': 'JO',
  'Asia/Beirut': 'LB',
  'Asia/Baghdad': 'IQ',
  'Europe/Istanbul': 'TR',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
  'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT',
  'Europe/London': 'GB',
  'Europe/Amsterdam': 'NL',
  'Europe/Brussels': 'BE',
  'Europe/Zurich': 'CH',
  'Europe/Stockholm': 'SE',
  'Europe/Warsaw': 'PL',
  'Europe/Moscow': 'RU',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Toronto': 'CA',
  'America/Sao_Paulo': 'BR',
  'America/Mexico_City': 'MX',
  'Asia/Kolkata': 'IN',
  'Asia/Karachi': 'PK',
  'Asia/Jakarta': 'ID',
  'Asia/Kuala_Lumpur': 'MY',
  'Asia/Tokyo': 'JP',
  'Asia/Seoul': 'KR',
  'Asia/Shanghai': 'CN',
  'Australia/Sydney': 'AU',
};

export function normalizeCountryCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
}

export function normalizeCountriesList(list: string[] | undefined): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const code = normalizeCountryCode(String(item || ''));
    if (code.length === 2 && !seen.has(code)) {
      seen.add(code);
      out.push(code);
    }
    if (out.length >= 60) break;
  }
  return out;
}

export function getCountryLabel(code: string): string {
  const norm = normalizeCountryCode(code);
  const found = COMMON_COUNTRIES.find((c) => c.code === norm);
  return found ? `${found.flag} ${found.name}` : norm || 'Unknown';
}

/** Synchronous best-effort country guess using cached lookup, timezone, and browser locale. */
export function detectCountrySync(preferredCountry?: string): string {
  const override = normalizeCountryCode(preferredCountry || '');
  if (override.length === 2) return override;

  if (typeof window !== 'undefined') {
    try {
      const cachedRaw = localStorage.getItem(COUNTRY_CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as { code?: string; ts?: number };
        if (
          cached.code &&
          /^[A-Z]{2}$/.test(cached.code) &&
          typeof cached.ts === 'number' &&
          Date.now() - cached.ts < COUNTRY_CACHE_TTL_MS
        ) {
          return cached.code;
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TIMEZONE_TO_COUNTRY[tz]) {
      return TIMEZONE_TO_COUNTRY[tz];
    }
  } catch {
    // Ignore Intl errors
  }

  if (typeof navigator !== 'undefined') {
    const locales = [navigator.language, ...(navigator.languages || [])].filter(Boolean);
    for (const loc of locales) {
      const match = loc.match(/[-_]([A-Za-z]{2})\b/);
      if (match) return match[1].toUpperCase();
    }
  }

  return '';
}

/** Non-blocking background IP country detection cached for 24 hours. */
export async function detectCountryAsync(preferredCountry?: string): Promise<string> {
  const override = normalizeCountryCode(preferredCountry || '');
  if (override.length === 2) return override;

  const fallback = detectCountrySync();
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return fallback;

  try {
    const cachedRaw = localStorage.getItem(COUNTRY_CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw) as { code?: string; ts?: number };
      if (
        cached.code &&
        /^[A-Z]{2}$/.test(cached.code) &&
        typeof cached.ts === 'number' &&
        Date.now() - cached.ts < COUNTRY_CACHE_TTL_MS
      ) {
        return cached.code;
      }
    }
  } catch {
    // Ignore
  }

  try {
    const failedAtRaw =
      sessionStorage.getItem(COUNTRY_FAIL_KEY) || localStorage.getItem(COUNTRY_FAIL_KEY);
    const failedAt = failedAtRaw ? Number(failedAtRaw) : 0;
    if (failedAt && Date.now() - failedAt < COUNTRY_FAIL_COOLDOWN_MS) {
      return fallback;
    }
  } catch {
    // Ignore storage errors
  }

  const recordFailure = () => {
    const now = String(Date.now());
    try {
      sessionStorage.setItem(COUNTRY_FAIL_KEY, now);
    } catch {
      // Ignore
    }
    try {
      localStorage.setItem(COUNTRY_FAIL_KEY, now);
    } catch {
      // Ignore
    }
  };

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch('https://ipapi.co/country/', {
      signal: controller.signal,
      cache: 'no-store',
    });
    if (res.ok) {
      const code = normalizeCountryCode(await res.text());
      if (code.length === 2) {
        try {
          localStorage.setItem(COUNTRY_CACHE_KEY, JSON.stringify({ code, ts: Date.now() }));
        } catch {
          // Ignore storage errors
        }
        return code;
      }
    }
    // Back off on 429/403/5xx so repeated visits do not get rate-limited
    recordFailure();
  } catch {
    recordFailure();
  } finally {
    window.clearTimeout(timer);
  }
  return fallback;
}

export type AvailabilityReason = 'available' | 'coming_soon' | 'not_published' | 'country_blocked';

export interface AppAvailabilityResult {
  available: boolean;
  comingSoon?: boolean;
  reason: AvailabilityReason;
  badge: string;
  message: string;
  userCountry: string;
  countryMode: CountryRuleMode;
}

/**
 * Evaluate whether an app is available to download/install right now for the given country.
 * Handles:
 *  - Coming soon -> pre-register CTA (auto-installs on release)
 *  - Not published yet -> "Not available"
 *  - All countries -> available everywhere
 *  - Allowlist ('allow') -> available ONLY in listed countries; otherwise "Not available for your country"
 *  - Blocklist ('deny') -> available everywhere EXCEPT listed countries; otherwise "Not available for your country"
 */
export function evaluateAppAvailability(
  app: Pick<StoreApp, 'releaseAvailability' | 'countryMode' | 'countries'>,
  userCountryCode: string,
  labels?: {
    notAvailable: string;
    notPublishedYet: string;
    notAvailableInCountry: string;
    comingSoon?: string;
    comingSoonMessage?: string;
  }
): AppAvailabilityResult {
  const comingSoon = labels?.comingSoon || 'Coming soon';
  const comingSoonMessage =
    labels?.comingSoonMessage ||
    'Coming soon — Pre-register to download and install automatically on release.';
  const notAvailable = labels?.notAvailable || 'Not available';
  const notPublishedYet =
    labels?.notPublishedYet || 'This app has not been published yet.';
  const notAvailableInCountry =
    labels?.notAvailableInCountry || 'Not available for your country';

  const country = normalizeCountryCode(userCountryCode);
  const mode: CountryRuleMode =
    app.countryMode === 'allow' || app.countryMode === 'deny' ? app.countryMode : 'all';
  const list = normalizeCountriesList(app.countries);

  if (app.releaseAvailability === 'coming_soon') {
    return {
      available: false,
      comingSoon: true,
      reason: 'coming_soon',
      badge: comingSoon,
      message: comingSoonMessage,
      userCountry: country,
      countryMode: mode,
    };
  }

  if (app.releaseAvailability === 'not_published') {
    return {
      available: false,
      reason: 'not_published',
      badge: notAvailable,
      message: notPublishedYet,
      userCountry: country,
      countryMode: mode,
    };
  }

  if (mode === 'allow' && list.length > 0) {
    const allowed = Boolean(country && list.includes(country));
    if (!allowed) {
      return {
        available: false,
        reason: 'country_blocked',
        badge: notAvailableInCountry,
        message: country
          ? `${notAvailableInCountry} (${getCountryLabel(country)}).`
          : notAvailableInCountry,
        userCountry: country,
        countryMode: mode,
      };
    }
  }

  if (mode === 'deny' && list.length > 0) {
    const blocked = Boolean(country && list.includes(country));
    if (blocked) {
      return {
        available: false,
        reason: 'country_blocked',
        badge: notAvailableInCountry,
        message: `${notAvailableInCountry} (${getCountryLabel(country)}).`,
        userCountry: country,
        countryMode: mode,
      };
    }
  }

  return {
    available: true,
    reason: 'available',
    badge: '',
    message: '',
    userCountry: country,
    countryMode: mode,
  };
}

/** Resolves an app's 14-category listing ID, gracefully falling back to its primary category. */
export function getAppListingCategory(
  app: Pick<StoreApp, 'category' | 'listingCategory'>
): ListingCategoryId {
  if (
    app.listingCategory &&
    (LISTING_CATEGORY_IDS as readonly string[]).includes(app.listingCategory)
  ) {
    return app.listingCategory;
  }
  return app.category;
}
