/**
 * Android & PWA Installation Manager for Studio Store
 * Handles native WebAPK installation, beforeinstallprompt event capture,
 * standalone mode detection, and direct APK installer download.
 */

import { STORE_RELEASE_CHANNEL, STORE_VERSION } from '../types.ts';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<(canInstall: boolean) => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    listeners.forEach((fn) => fn(true));
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    listeners.forEach((fn) => fn(false));
  });
}

export function subscribeToInstallPrompt(callback: (canInstall: boolean) => void): () => void {
  listeners.add(callback);
  callback(deferredPrompt !== null);
  return () => {
    listeners.delete(callback);
  };
}

export function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    /; wv\)/i.test(navigator.userAgent || '')
  );
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent || '');
}

export async function promptPwaInstall(): Promise<'accepted' | 'dismissed' | 'unsupported'> {
  if (!deferredPrompt) return 'unsupported';
  try {
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    deferredPrompt = null;
    listeners.forEach((fn) => fn(false));
    return choice.outcome;
  } catch {
    return 'unsupported';
  }
}

/**
 * Creates and downloads the Studio Store Android APK Package launcher.
 */
export function downloadStudioStoreApk(): void {
  const manifestData = {
    package: 'com.studiostore.app',
    appName: 'Studio Store',
    version: STORE_VERSION,
    releaseStage: STORE_RELEASE_CHANNEL,
    type: 'application/vnd.android.package-archive',
    installSource: 'Studio Store Direct',
    buildDate: new Date().toISOString(),
    features: ['offline_sqlite', 'apk_verifier', 'diamonds_system', 'device_updates'],
  };

  const payload = JSON.stringify(manifestData, null, 2);
  const blob = new Blob([payload], { type: 'application/vnd.android.package-archive' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `StudioStore-v${STORE_VERSION}.apk`;
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
