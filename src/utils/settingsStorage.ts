import { DEFAULT_USER_SETTINGS, type ThemePreference, type UserSettings } from '../types.ts';
import {
  getNativeSystemTheme,
  hasNativeFolderPicker,
  setNativeSystemBarTheme,
} from './nativeInstalledApps.ts';

const SETTINGS_KEY = 'buildshelf-settings-v2';

export function loadUserSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      // Migrate legacy theme toggle preference if present
      const legacyTheme = localStorage.getItem('buildshelf-theme-v1');
      if (legacyTheme === 'dark' || legacyTheme === 'light') {
        return { ...DEFAULT_USER_SETTINGS, theme: legacyTheme };
      }
      return { ...DEFAULT_USER_SETTINGS };
    }
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    const theme: ThemePreference =
      parsed.theme === 'light' || parsed.theme === 'dark' || parsed.theme === 'system'
        ? parsed.theme
        : DEFAULT_USER_SETTINGS.theme;
    const downloadNetworkMode =
      parsed.downloadNetworkMode === 'wifi_and_data' ||
      parsed.downloadNetworkMode === 'wifi_only' ||
      parsed.downloadNetworkMode === 'ask'
        ? parsed.downloadNetworkMode
        : DEFAULT_USER_SETTINGS.downloadNetworkMode;
    return {
      theme,
      downloadFolderLabel:
        typeof parsed.downloadFolderLabel === 'string' && parsed.downloadFolderLabel.trim()
          ? parsed.downloadFolderLabel.trim().slice(0, 120)
          : DEFAULT_USER_SETTINGS.downloadFolderLabel,
      askFolderPerDownload: Boolean(parsed.askFolderPerDownload),
      downloadNetworkMode,
      downloadNotifications:
        typeof parsed.downloadNotifications === 'boolean'
          ? parsed.downloadNotifications
          : DEFAULT_USER_SETTINGS.downloadNotifications,
      updateNotifications:
        typeof parsed.updateNotifications === 'boolean'
          ? parsed.updateNotifications
          : DEFAULT_USER_SETTINGS.updateNotifications,
      autoUpdateCheck:
        typeof parsed.autoUpdateCheck === 'boolean'
          ? parsed.autoUpdateCheck
          : DEFAULT_USER_SETTINGS.autoUpdateCheck,
      autoInstallUpdates:
        typeof parsed.autoInstallUpdates === 'boolean'
          ? parsed.autoInstallUpdates
          : DEFAULT_USER_SETTINGS.autoInstallUpdates,
      saveDownloadHistory:
        typeof parsed.saveDownloadHistory === 'boolean'
          ? parsed.saveDownloadHistory
          : DEFAULT_USER_SETTINGS.saveDownloadHistory,
      anonymousUsageMetrics: Boolean(parsed.anonymousUsageMetrics),
      backgroundKeepAlive:
        typeof parsed.backgroundKeepAlive === 'boolean'
          ? parsed.backgroundKeepAlive
          : DEFAULT_USER_SETTINGS.backgroundKeepAlive,
      preferredCountry:
        typeof parsed.preferredCountry === 'string'
          ? parsed.preferredCountry.trim().toUpperCase().slice(0, 2)
          : '',
      requireFingerprintBeforeDownload:
        typeof parsed.requireFingerprintBeforeDownload === 'boolean'
          ? parsed.requireFingerprintBeforeDownload
          : DEFAULT_USER_SETTINGS.requireFingerprintBeforeDownload,
      autoOpenAfterInstall:
        typeof parsed.autoOpenAfterInstall === 'boolean'
          ? parsed.autoOpenAfterInstall
          : DEFAULT_USER_SETTINGS.autoOpenAfterInstall,
    };
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

export function saveUserSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    localStorage.setItem('buildshelf-theme-v1', settings.theme);
  } catch {
    // Ignore quota or private-browsing errors
  }
}

export function resolveEffectiveTheme(theme: ThemePreference): 'light' | 'dark' {
  if (theme === 'dark') return 'dark';
  if (theme === 'light') return 'light';
  // Prefer Android's live Configuration.uiMode when inside the native shell so System theme is always accurate
  const nativeTheme = getNativeSystemTheme();
  if (nativeTheme) return nativeTheme;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function applyThemeToDocument(theme: ThemePreference): 'light' | 'dark' {
  const effective = resolveEffectiveTheme(theme);
  const root = document.documentElement;
  if (effective === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.style.colorScheme = effective;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', effective === 'dark' ? '#161211' : '#FFF8F7');
  }
  setNativeSystemBarTheme(effective === 'dark');
  return effective;
}

export function supportsDirectoryPicker(): boolean {
  if (typeof window === 'undefined') return false;
  if (hasNativeFolderPicker()) return true;
  try {
    if (window.self !== window.top) return false;
  } catch {
    return false;
  }
  return (
    'showDirectoryPicker' in window &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  );
}
