export interface BuildShelfNativeBridge {
  checkInstalledPackages?: (packageNamesJson: string) => string;
  scanInstalledPackages?: (packageNamesJson: string) => void;
  scanAllDeclaredPackages?: () => string;
  getInstalledVersions?: (packageNamesJson: string) => string;
  getInstalledVersion?: (packageName: string) => string;
  openApp?: (packageName: string) => boolean;
  openAppSettings?: (packageName: string) => boolean;
  uninstallApp?: (packageName: string) => boolean;
  uninstallAppForApp?: (appId: string, packageName: string) => boolean;
  installOrUpdateApk?: (url: string, packageName: string, appTitle: string) => boolean;
  installOrUpdateApkForApp?: (
    url: string,
    appId: string,
    packageName: string,
    appTitle: string
  ) => boolean;
  downloadFile?: (url: string, fileName: string, title: string) => boolean;
  downloadFileToFolder?: (url: string, fileName: string, title: string, folderPath: string) => boolean;
  saveBase64File?: (base64Data: string, fileName: string, mimeType: string) => boolean;
  saveBase64FileToFolder?: (
    base64Data: string,
    fileName: string,
    mimeType: string,
    folderPath: string
  ) => boolean;
  hasFolderPicker?: () => boolean;
  pickDownloadFolder?: (requestId: string) => boolean;
  notifyAppUpdate?: (appId: string, title: string, body: string, packageName: string) => boolean;
  notifyNewApp?: (appId: string, title: string, body: string) => boolean;
  requestNotificationPermission?: () => void;
  getSystemTheme?: () => string;
  setSystemBarTheme?: (isDark: boolean) => void;
  getNetworkType?: () => string;
  getPermissionsStatus?: () => string;
  requestAllPermissions?: () => void;
  openInstallUnknownAppsSettings?: () => boolean;
  setKeepScreenOn?: (enabled: boolean) => void;
  getAppVersion?: () => string;
  signInWithGoogle?: (webClientId: string) => void;
  signOutGoogle?: (webClientId: string) => void;
  openExternalUrl?: (url: string) => boolean;
  isBiometricAvailable?: () => boolean;
  authenticateBiometric?: (requestId: string, title: string, subtitle: string) => void;
}

declare global {
  interface Window {
    StudioStoreNative?: BuildShelfNativeBridge;
    BuildShelfNative?: BuildShelfNativeBridge;
    __studioStoreHandleBack?: () => 'handled' | 'exit';
  }
}

export const NATIVE_INSTALLED_APPS_EVENT = 'buildshelf:installed-apps';
export const NATIVE_INSTALL_PROGRESS_EVENT = 'studiostore:install-progress';
export const NATIVE_INSTALL_COMPLETE_EVENT = 'studiostore:install-complete';
export const NATIVE_UNINSTALL_COMPLETE_EVENT = 'studiostore:uninstall-complete';
export const NATIVE_GOOGLE_AUTH_RESULT_EVENT = 'studiostore:google-auth-result';
export const NATIVE_BIOMETRIC_RESULT_EVENT = 'studiostore:biometric-result';
export const NATIVE_FOLDER_PICKER_RESULT_EVENT = 'studiostore:folder-picker-result';
export const NATIVE_SYSTEM_THEME_EVENT = 'studiostore:system-theme-changed';
export const NATIVE_PERMISSIONS_UPDATED_EVENT = 'studiostore:permissions-updated';

function getNativeBridge(): BuildShelfNativeBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.StudioStoreNative || window.BuildShelfNative;
}

export type InstalledAppsMap = Record<string, boolean>;
export type InstalledVersionsMap = Record<string, string>;

const SAFE_PKG_REGEX = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;
const SAFE_PKG_ANY_CASE_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;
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
  const pkg = packageName.trim();
  if (!SAFE_PKG_ANY_CASE_REGEX.test(pkg)) return false;
  try {
    return Boolean(bridge.openApp(pkg));
  } catch {
    return false;
  }
}

/** Open Android's App Info screen as a fallback when an app has no launcher activity. */
export function openNativeAppSettings(packageName: string): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.openAppSettings !== 'function') return false;
  const pkg = packageName.trim();
  if (!SAFE_PKG_ANY_CASE_REGEX.test(pkg)) return false;
  try {
    return Boolean(bridge.openAppSettings(pkg));
  } catch {
    return false;
  }
}

/** Sync the Android system navigation bar and status bar background with the active app theme. */
export function setNativeSystemBarTheme(isDark: boolean): void {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.setSystemBarTheme !== 'function') return;
  try {
    bridge.setSystemBarTheme(Boolean(isDark));
  } catch {
    // Ignore bridge errors outside wrapper origin
  }
}

/** True when the Android APK bridge exposes native uninstall support. */
export function hasNativeUninstall(): boolean {
  const bridge = getNativeBridge();
  return Boolean(
    bridge &&
      (typeof bridge.uninstallAppForApp === 'function' || typeof bridge.uninstallApp === 'function')
  );
}

/** Ask the Android WebView bridge to open the system uninstall dialog for a package. */
export function uninstallNativeApp(packageName: string, appId?: string): boolean {
  const bridge = getNativeBridge();
  if (!bridge) return false;
  const pkg = packageName.trim();
  if (!SAFE_PKG_ANY_CASE_REGEX.test(pkg)) return false;
  try {
    if (typeof bridge.uninstallAppForApp === 'function') {
      return Boolean(bridge.uninstallAppForApp((appId || '').trim(), pkg));
    }
    if (typeof bridge.uninstallApp === 'function') {
      return Boolean(bridge.uninstallApp(pkg));
    }
    return false;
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
export function downloadNativeFile(
  url: string,
  fileName: string,
  title?: string,
  folderPath?: string
): boolean {
  const bridge = getNativeBridge();
  if (!bridge) return false;
  if (!/^https:\/\//i.test(url.trim())) return false;
  try {
    if (folderPath && typeof bridge.downloadFileToFolder === 'function') {
      return Boolean(bridge.downloadFileToFolder(url.trim(), fileName, title || fileName, folderPath));
    }
    if (typeof bridge.downloadFile === 'function') {
      return Boolean(bridge.downloadFile(url.trim(), fileName, title || fileName));
    }
    return false;
  } catch {
    return false;
  }
}

/** Save an in-memory Blob (SQLite backup, SQL export, manifest, etc.) to Android Downloads folder or subfolder. */
export function saveNativeBlob(blob: Blob, fileName: string, folderPath?: string): boolean {
  const bridge = getNativeBridge();
  if (!bridge) return false;
  if (blob.size > 24 * 1024 * 1024) return false;
  try {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result !== 'string') return;
      try {
        if (folderPath && typeof bridge.saveBase64FileToFolder === 'function') {
          bridge.saveBase64FileToFolder(
            reader.result,
            fileName,
            blob.type || 'application/octet-stream',
            folderPath
          );
        } else {
          bridge.saveBase64File?.(
            reader.result,
            fileName,
            blob.type || 'application/octet-stream'
          );
        }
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

/** True when the Android shell exposes native folder picker (Storage Access Framework). */
export function hasNativeFolderPicker(): boolean {
  const bridge = getNativeBridge();
  return Boolean(
    bridge &&
      (typeof bridge.pickDownloadFolder === 'function' ||
        (typeof bridge.hasFolderPicker === 'function' && bridge.hasFolderPicker()))
  );
}

export interface NativeFolderPickResult {
  path: string | null;
  cancelled?: boolean;
}

/** Launch Android's native SAF folder picker dialog to select any directory. */
export function requestNativeFolderPicker(timeoutMs = 60000): Promise<string | null> {
  return new Promise((resolve) => {
    const bridge = getNativeBridge();
    const requestId = `dir_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    if (!bridge || typeof bridge.pickDownloadFolder !== 'function') {
      resolve(null);
      return;
    }

    let settled = false;
    const cleanup = () => {
      window.removeEventListener(NATIVE_FOLDER_PICKER_RESULT_EVENT, handleEvent as EventListener);
      window.clearTimeout(timer);
    };
    const finish = (path: string | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(path);
    };
    const handleEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ requestId?: string; path?: string; cancelled?: boolean } | undefined>).detail;
      if (!detail || detail.requestId !== requestId) return;
      finish(detail.path || null);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);

    window.addEventListener(NATIVE_FOLDER_PICKER_RESULT_EVENT, handleEvent as EventListener);
    try {
      const launched = bridge.pickDownloadFolder(requestId);
      if (!launched) finish(null);
    } catch {
      finish(null);
    }
  });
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
  appTitle?: string,
  appId?: string
): boolean {
  const bridge = getNativeBridge();
  if (!bridge) return false;
  if (!/^https:\/\//i.test(url.trim())) return false;
  try {
    if (typeof bridge.installOrUpdateApkForApp === 'function') {
      return Boolean(
        bridge.installOrUpdateApkForApp(url.trim(), appId || '', packageName || '', appTitle || '')
      );
    }
    if (typeof bridge.installOrUpdateApk === 'function') {
      return Boolean(bridge.installOrUpdateApk(url.trim(), packageName || '', appTitle || ''));
    }
    return false;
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

/** True when running inside the native Android APK shell. */
export function isNativeAndroidShell(): boolean {
  return Boolean(getNativeBridge());
}

/** Read OS dark/light mode directly from Android Configuration.uiMode when available. */
export function getNativeSystemTheme(): 'dark' | 'light' | null {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getSystemTheme !== 'function') return null;
  try {
    const val = bridge.getSystemTheme()?.trim().toLowerCase();
    return val === 'dark' ? 'dark' : val === 'light' ? 'light' : null;
  } catch {
    return null;
  }
}

export function getNativeNetworkType(): 'wifi' | 'cellular' | 'none' | null {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getNetworkType !== 'function') return null;
  try {
    const val = bridge.getNetworkType()?.trim().toLowerCase();
    if (val === 'wifi' || val === 'cellular' || val === 'none') return val;
    return null;
  } catch {
    return null;
  }
}

export interface NativePermissionsStatus {
  isAndroid: boolean;
  notificationsGranted: boolean;
  canInstallPackages: boolean;
  storageNeeded: boolean;
  storageGranted: boolean;
  allGranted: boolean;
}

/** Read live status of all required Android runtime permissions. */
export function getNativePermissionsStatus(): NativePermissionsStatus | null {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getPermissionsStatus !== 'function') return null;
  try {
    const raw = bridge.getPermissionsStatus();
    const parsed = JSON.parse(raw) as Partial<NativePermissionsStatus>;
    return {
      isAndroid: true,
      notificationsGranted: Boolean(parsed.notificationsGranted),
      canInstallPackages: Boolean(parsed.canInstallPackages),
      storageNeeded: Boolean(parsed.storageNeeded),
      storageGranted: parsed.storageGranted !== false,
      allGranted: Boolean(parsed.allGranted),
    };
  } catch {
    return null;
  }
}

/** Trigger Android runtime permission request dialog for notifications (and legacy storage if applicable). */
export function requestNativeAllPermissions(): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.requestAllPermissions !== 'function') return false;
  try {
    bridge.requestAllPermissions();
    return true;
  } catch {
    return false;
  }
}

/** Open Android Settings screen for Install Unknown Apps for KM Studio Store. */
export function openNativeInstallUnknownAppsSettings(): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.openInstallUnknownAppsSettings !== 'function') return false;
  try {
    return Boolean(bridge.openInstallUnknownAppsSettings());
  } catch {
    return false;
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

/** Show a real Android notification when a new app is uploaded or becomes available. */
export function notifyNativeNewApp(
  appId: string,
  title: string,
  body: string
): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.notifyNewApp !== 'function') return false;
  try {
    return Boolean(bridge.notifyNewApp(appId, title, body));
  } catch {
    return false;
  }
}

/** Request browser Notification permission when supported (no-op in unsupported webviews). */
export function requestWebNotificationPermission(): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
}

/** Send a browser/PWA notification using the custom Studio Store notification icon. */
export function showWebNotification(
  title: string,
  body: string,
  iconUrl: string,
  tag?: string
): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(title, {
      body,
      icon: iconUrl,
      badge: iconUrl,
      tag,
    });
    return true;
  } catch {
    return false;
  }
}

export interface NativeGoogleAuthResult {
  idToken?: string;
  email?: string;
  displayName?: string;
  photoUrl?: string;
  error?: string;
  code?: number;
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

/** Clear cached Play Services account selection on sign-out so next login can choose any account. */
export function requestNativeGoogleSignOut(webClientId = ''): void {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.signOutGoogle !== 'function') return;
  try {
    bridge.signOutGoogle(webClientId);
  } catch {
    // Non-fatal on older APK builds
  }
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

export interface NativeBiometricResult {
  requestId: string;
  success: boolean;
  error?: string;
  unavailable?: boolean;
}

/** True when running inside an Android APK that exposes native BiometricPrompt. */
export function hasNativeBiometric(): boolean {
  const bridge = getNativeBridge();
  return Boolean(bridge && typeof bridge.authenticateBiometric === 'function');
}

/** Checks whether the device has biometric hardware/screen lock enrolled and ready. */
export function isNativeBiometricAvailable(): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.isBiometricAvailable !== 'function') return false;
  try {
    return Boolean(bridge.isBiometricAvailable());
  } catch {
    return false;
  }
}

/** Prompt the user for real Android fingerprint / device credential verification. */
export function requestNativeBiometric(
  title: string,
  subtitle: string,
  timeoutMs = 60000
): Promise<NativeBiometricResult> {
  return new Promise((resolve) => {
    const bridge = getNativeBridge();
    const requestId = `bio_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    if (!bridge || typeof bridge.authenticateBiometric !== 'function') {
      resolve({
        requestId,
        success: false,
        unavailable: true,
        error: 'Fingerprint verification is only available inside the Android app.',
      });
      return;
    }

    let settled = false;
    const cleanup = () => {
      window.removeEventListener(NATIVE_BIOMETRIC_RESULT_EVENT, handleEvent as EventListener);
      window.clearTimeout(timer);
    };
    const finish = (result: NativeBiometricResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };
    const handleEvent = (event: Event) => {
      const detail = (event as CustomEvent<NativeBiometricResult | undefined>).detail;
      if (!detail || detail.requestId !== requestId) return;
      finish(detail);
    };
    const timer = window.setTimeout(() => {
      finish({
        requestId,
        success: false,
        error: 'Fingerprint verification timed out. Please try again.',
      });
    }, timeoutMs);

    window.addEventListener(NATIVE_BIOMETRIC_RESULT_EVENT, handleEvent as EventListener);
    try {
      bridge.authenticateBiometric(requestId, title, subtitle);
    } catch {
      finish({
        requestId,
        success: false,
        unavailable: true,
        error: 'Could not open fingerprint prompt.',
      });
    }
  });
}
