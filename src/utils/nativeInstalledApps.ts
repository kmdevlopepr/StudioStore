export interface BuildShelfNativeBridge {
  checkInstalledPackages?: (packageNamesJson: string) => string;
  scanInstalledPackages?: (packageNamesJson: string) => void;
  scanAllDeclaredPackages?: () => string;
  getInstalledVersions?: (packageNamesJson: string) => string;
  getInstalledVersion?: (packageName: string) => string;
  openApp?: (packageName: string) => boolean;
  installOrUpdateApk?: (url: string, packageName: string, appTitle: string) => boolean;
  downloadFile?: (url: string, fileName: string, title: string) => boolean;
  saveBase64File?: (base64Data: string, fileName: string, mimeType: string) => boolean;
  notifyAppUpdate?: (appId: string, title: string, body: string, packageName: string) => boolean;
  requestNotificationPermission?: () => void;
  setRefreshing?: (refreshing: boolean) => void;
  hasNativeRefresh?: () => boolean;
  setKeepScreenOn?: (enabled: boolean) => void;
  getAppVersion?: () => string;
  signInWithGoogle?: (webClientId: string) => void;
  getSigningSha1?: () => string;
  openExternalUrl?: (url: string) => boolean;
}

declare global {
  interface Window {
    StudioStoreNative?: BuildShelfNativeBridge;
    BuildShelfNative?: BuildShelfNativeBridge;
  }
}

export const NATIVE_INSTALLED_APPS_EVENT = 'buildshelf:installed-apps';
export const NATIVE_INSTALL_PROGRESS_EVENT = 'studiostore:install-progress';
export const NATIVE_INSTALL_COMPLETE_EVENT = 'studiostore:install-complete';
export const NATIVE_REFRESH_EVENT = 'studiostore:native-refresh';
export const NATIVE_GOOGLE_AUTH_RESULT_EVENT = 'studiostore:google-auth-result';

function getNativeBridge(): BuildShelfNativeBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.StudioStoreNative || window.BuildShelfNative;
}

export type InstalledAppsMap = Record<string, boolean>;
export type InstalledVersionsMap = Record<string, string>;

const SAFE_PKG_REGEX = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;
const SAFE_VER_REGEX = /^[0-9][0-9a-zA-Z._+-]{0,31}$/;

/** Normalize and validate an untrusted JSON map `{ packageName: boolean | { installed, version } }` from the native bridge. */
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
    if (typeof value === 'boolean') {
      out[pkg] = value;
    } else if (value && typeof value === 'object') {
      const entry = value as { installed?: unknown };
      if (typeof entry.installed === 'boolean') out[pkg] = entry.installed;
    }
  }
  return out;
}

/** Extract safe installed version strings from either `{ pkg: "1.2.3" }` or `{ pkg: { installed: true, version: "1.2.3" } }`. */
export function normalizeInstalledVersionsMap(raw: unknown): InstalledVersionsMap {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};

  const out: InstalledVersionsMap = {};
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    const pkg = key.trim().toLowerCase();
    if (!SAFE_PKG_REGEX.test(pkg)) continue;
    let ver = '';
    if (typeof value === 'string') {
      ver = value.trim();
    } else if (value && typeof value === 'object') {
      const entry = value as { version?: unknown; versionName?: unknown };
      if (typeof entry.version === 'string') ver = entry.version.trim();
      else if (typeof entry.versionName === 'string') ver = entry.versionName.trim();
    }
    if (ver && SAFE_VER_REGEX.test(ver)) {
      out[pkg] = ver;
    }
  }
  return out;
}

/** True when running inside the Android WebView wrapper exposing `window.BuildShelfNative`. */
export function hasNativeAppDetector(): boolean {
  const bridge = getNativeBridge();
  return Boolean(
    bridge &&
      (typeof bridge.scanInstalledPackages === 'function' ||
        typeof bridge.checkInstalledPackages === 'function' ||
        typeof bridge.scanAllDeclaredPackages === 'function' ||
        typeof bridge.getInstalledVersions === 'function' ||
        typeof bridge.getInstalledVersion === 'function')
  );
}

/** Ask the Android WebView bridge to open an installed package directly. */
export function launchNativeApp(packageName: string): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.openApp !== 'function') return false;
  const pkg = packageName.trim().toLowerCase();
  if (!SAFE_PKG_REGEX.test(pkg)) return false;
  try {
    return Boolean(bridge.openApp(pkg));
  } catch {
    return false;
  }
}

export interface NativeScanResult {
  installed: InstalledAppsMap;
  versions: InstalledVersionsMap;
}

/**
 * Ask the Android WebView bridge which packages are installed and (when supported) their versions.
 * Prefers async events (`NATIVE_INSTALLED_APPS_EVENT`) while returning any immediate sync snapshot.
 */
export function requestNativeInstalledScan(packageNames: string[]): NativeScanResult {
  const empty: NativeScanResult = { installed: {}, versions: {} };
  if (typeof window === 'undefined') return empty;
  const bridge = getNativeBridge();
  if (!bridge) return empty;

  const cleaned = Array.from(
    new Set(
      packageNames
        .map((p) => p.trim().toLowerCase())
        .filter((p) => SAFE_PKG_REGEX.test(p))
    )
  ).slice(0, 200);

  if (cleaned.length === 0) return empty;

  const payload = JSON.stringify(cleaned);
  let installed: InstalledAppsMap = {};
  let versions: InstalledVersionsMap = {};

  if (typeof bridge.checkInstalledPackages === 'function') {
    try {
      const raw = bridge.checkInstalledPackages(payload);
      installed = { ...installed, ...normalizeInstalledAppsMap(raw) };
      versions = { ...versions, ...normalizeInstalledVersionsMap(raw) };
    } catch {
      // Ignore bridge errors outside wrapper origin
    }
  } else if (typeof bridge.scanAllDeclaredPackages === 'function') {
    try {
      const raw = bridge.scanAllDeclaredPackages();
      installed = { ...installed, ...normalizeInstalledAppsMap(raw) };
      versions = { ...versions, ...normalizeInstalledVersionsMap(raw) };
    } catch {
      // Ignore
    }
  }

  if (typeof bridge.getInstalledVersions === 'function') {
    try {
      const raw = bridge.getInstalledVersions(payload);
      const verMap = normalizeInstalledVersionsMap(raw);
      versions = { ...versions, ...verMap };
      for (const pkg of Object.keys(verMap)) {
        if (installed[pkg] === undefined) installed[pkg] = true;
      }
    } catch {
      // Ignore
    }
  } else if (typeof bridge.getInstalledVersion === 'function') {
    for (const pkg of cleaned) {
      if (installed[pkg] === false) continue;
      try {
        const ver = bridge.getInstalledVersion(pkg)?.trim();
        if (ver && SAFE_VER_REGEX.test(ver)) {
          versions[pkg] = ver;
          if (installed[pkg] === undefined) installed[pkg] = true;
        }
      } catch {
        // Ignore single-package errors
      }
    }
  }

  if (typeof bridge.scanInstalledPackages === 'function') {
    try {
      bridge.scanInstalledPackages(payload);
    } catch {
      // Ignore async bridge trigger errors
    }
  }

  return { installed, versions };
}

/** Backwards-compatible helper returning just the `{ packageName: boolean }` map. */
export function requestNativeInstalledApps(packageNames: string[]): InstalledAppsMap {
  return requestNativeInstalledScan(packageNames).installed;
}

/** True when running inside the native Android APK shell with DownloadManager support. */
export function hasNativeDownloader(): boolean {
  const bridge = getNativeBridge();
  return Boolean(bridge && typeof bridge.downloadFile === 'function');
}

/** Hand an HTTPS download (e.g. an APK) to Android's native DownloadManager + installer. */
export function downloadNativeFile(url: string, fileName: string, title?: string): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.downloadFile !== 'function') return false;
  if (!/^https:\/\//i.test(url.trim())) return false;
  try {
    return Boolean(bridge.downloadFile(url.trim(), fileName, title || fileName));
  } catch {
    return false;
  }
}

/** Save an in-memory Blob (SQLite backup, SQL export, manifest, etc.) to Android Downloads. */
export function saveNativeBlob(blob: Blob, fileName: string): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.saveBase64File !== 'function') return false;
  if (blob.size > 24 * 1024 * 1024) return false;
  try {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result !== 'string') return;
      try {
        bridge.saveBase64File?.(
          reader.result,
          fileName,
          blob.type || 'application/octet-stream'
        );
      } catch {
        // Ignore bridge write errors
      }
    };
    reader.readAsDataURL(blob);
    return true;
  } catch {
    return false;
  }
}

/** Toggle Android FLAG_KEEP_SCREEN_ON during active background downloads. */
export function setNativeKeepScreenOn(enabled: boolean): void {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.setKeepScreenOn !== 'function') return;
  try {
    bridge.setKeepScreenOn(Boolean(enabled));
  } catch {
    // Ignore bridge errors
  }
}

/** Read the native APK versionName when running inside the Android wrapper. */
export function getNativeAppVersion(): string | null {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getAppVersion !== 'function') return null;
  try {
    const ver = bridge.getAppVersion()?.trim();
    return ver && SAFE_VER_REGEX.test(ver) ? ver : null;
  } catch {
    return null;
  }
}

/** Play-Store-style streaming install/update via Android PackageInstaller.Session. */
export function installOrUpdateNativeApk(
  url: string,
  packageName: string,
  appTitle?: string
): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.installOrUpdateApk !== 'function') return false;
  if (!/^https:\/\//i.test(url.trim())) return false;
  try {
    return Boolean(bridge.installOrUpdateApk(url.trim(), packageName || '', appTitle || ''));
  } catch {
    return false;
  }
}

/** Request Android 13+ POST_NOTIFICATIONS runtime permission when needed. */
export function requestNativeNotificationPermission(): void {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.requestNotificationPermission !== 'function') return;
  try {
    bridge.requestNotificationPermission();
  } catch {
    // Ignore
  }
}

/** Show a real Android notification when a followed app has an update. */
export function notifyNativeAppUpdate(
  appId: string,
  title: string,
  body: string,
  packageName?: string
): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.notifyAppUpdate !== 'function') return false;
  try {
    return Boolean(bridge.notifyAppUpdate(appId, title, body, packageName || ''));
  } catch {
    return false;
  }
}

/** Stop/start the native Android SwipeRefreshLayout spinner. */
export function setNativeRefreshing(refreshing: boolean): void {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.setRefreshing !== 'function') return;
  try {
    bridge.setRefreshing(Boolean(refreshing));
  } catch {
    // Ignore
  }
}

/** True when the Android shell provides native SwipeRefreshLayout. */
export function hasNativeSwipeRefresh(): boolean {
  const bridge = getNativeBridge();
  return Boolean(bridge && typeof bridge.hasNativeRefresh === 'function' && bridge.hasNativeRefresh());
}

export interface NativeGoogleAuthResult {
  idToken?: string;
  email?: string;
  displayName?: string;
  photoUrl?: string;
  error?: string;
  sha1?: string;
  code?: number;
}

/** Read this APK's live SHA-1 signing certificate fingerprint when running in Android. */
export function getNativeSigningSha1(): string | null {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getSigningSha1 !== 'function') return null;
  try {
    const val = bridge.getSigningSha1()?.trim();
    return val ? val : null;
  } catch {
    return null;
  }
}

/** Open a trusted HTTPS URL in Android's system browser. */
export function openNativeExternalUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!/^https:\/\//i.test(trimmed)) return false;
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.openExternalUrl !== 'function') return false;
  try {
    return Boolean(bridge.openExternalUrl(trimmed));
  } catch {
    return false;
  }
}

/** True when the Android shell exposes native Google Sign-In (Play Services Auth). */
export function hasNativeGoogleSignIn(): boolean {
  const bridge = getNativeBridge();
  return Boolean(bridge && typeof bridge.signInWithGoogle === 'function');
}

/** Launch native Google Sign-In picker in the Android APK and await the ID token result. */
export function requestNativeGoogleSignIn(
  webClientId: string,
  timeoutMs = 90000
): Promise<NativeGoogleAuthResult> {
  return new Promise((resolve) => {
    const bridge = getNativeBridge();
    if (!bridge || typeof bridge.signInWithGoogle !== 'function') {
      resolve({ error: 'Native Google Sign-In bridge is unavailable in this APK build.' });
      return;
    }
    let settled = false;
    const cleanup = () => {
      window.removeEventListener(NATIVE_GOOGLE_AUTH_RESULT_EVENT, handleEvent as EventListener);
      window.clearTimeout(timer);
    };
    const finish = (result: NativeGoogleAuthResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };
    const handleEvent = (event: Event) => {
      const detail = (event as CustomEvent<NativeGoogleAuthResult | undefined>).detail;
      finish(detail || { error: 'No Google Sign-In result received.' });
    };
    const timer = window.setTimeout(() => {
      finish({ error: 'Google Sign-In timed out. Please try again.' });
    }, timeoutMs);

    window.addEventListener(NATIVE_GOOGLE_AUTH_RESULT_EVENT, handleEvent as EventListener);
    try {
      bridge.signInWithGoogle(webClientId);
    } catch {
      finish({ error: 'Could not launch Android Google Sign-In picker.' });
    }
  });
}
