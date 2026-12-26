export interface BuildShelfNativeBridge {
  checkInstalledPackages?: (packageNamesJson: string) => string;
  scanInstalledPackages?: (packageNamesJson: string) => void;
  scanAllDeclaredPackages?: () => string;
}

declare global {
  interface Window {
    BuildShelfNative?: BuildShelfNativeBridge;
  }
}

export const NATIVE_INSTALLED_APPS_EVENT = 'buildshelf:installed-apps';

export type InstalledAppsMap = Record<string, boolean>;

const SAFE_PKG_REGEX = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;

/** Normalize and validate an untrusted JSON map `{ packageName: boolean }` from the native bridge. */
export function normalizeInstalledAppsMap(raw: unknown): InstalledAppsMap {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};

  const out: InstalledAppsMap = {};
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    const pkg = key.trim().toLowerCase();
    if (!SAFE_PKG_REGEX.test(pkg)) continue;
    if (typeof value === 'boolean') out[pkg] = value;
  }
  return out;
}

/** True when running inside the Android WebView wrapper exposing `window.BuildShelfNative`. */
export function hasNativeAppDetector(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = window.BuildShelfNative;
  return Boolean(
    bridge &&
      (typeof bridge.scanInstalledPackages === 'function' ||
        typeof bridge.checkInstalledPackages === 'function' ||
        typeof bridge.scanAllDeclaredPackages === 'function')
  );
}

/**
 * Ask the Android WebView bridge which of the given package names are installed.
 * Prefers the non-blocking async scan (results arrive on `NATIVE_INSTALLED_APPS_EVENT`),
 * falling back to synchronous `checkInstalledPackages` when only the sync method exists.
 */
export function requestNativeInstalledApps(packageNames: string[]): InstalledAppsMap {
  if (typeof window === 'undefined') return {};
  const bridge = window.BuildShelfNative;
  if (!bridge) return {};

  const cleaned = Array.from(
    new Set(
      packageNames
        .map((p) => p.trim().toLowerCase())
        .filter((p) => SAFE_PKG_REGEX.test(p))
    )
  ).slice(0, 200);

  if (cleaned.length === 0) return {};

  const payload = JSON.stringify(cleaned);

  // Return immediate sync snapshot when available, and trigger async scan if provided.
  let syncMap: InstalledAppsMap = {};
  if (typeof bridge.checkInstalledPackages === 'function') {
    try {
      syncMap = normalizeInstalledAppsMap(bridge.checkInstalledPackages(payload));
    } catch {
      syncMap = {};
    }
  } else if (typeof bridge.scanAllDeclaredPackages === 'function') {
    try {
      syncMap = normalizeInstalledAppsMap(bridge.scanAllDeclaredPackages());
    } catch {
      syncMap = {};
    }
  }

  if (typeof bridge.scanInstalledPackages === 'function') {
    try {
      bridge.scanInstalledPackages(payload);
    } catch {
      // Ignore bridge errors outside wrapper origin
    }
  }

  return syncMap;
}
