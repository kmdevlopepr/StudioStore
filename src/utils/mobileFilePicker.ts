/**
 * Detect whether the app is running inside a mobile app shell (Android WebView,
 * WebAPK/standalone PWA, or mobile OS) where custom extension filters like
 * ".apk" or multi-token MIME lists can cause `onShowFileChooser` to freeze.
 */
export function isMobileAppEnvironment(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const isAndroidOrMobile = /android|iphone|ipad|ipod|mobile|; wv\)/i.test(ua);
  return Boolean(isStandalone || isAndroidOrMobile);
}

/** Standard MIME accept string safe across Android WebView, iOS PWA, and desktop. */
export function getImageFileAccept(): string {
  return 'image/*';
}

/**
 * On Android WebView & mobile apps, extension-only accept filters (`.apk,.aab`)
 * are passed verbatim to `Intent.setType(".apk")`, throwing ActivityNotFoundException
 * and leaving `filePathCallback` hanging. Using a universal wildcard MIME on mobile
 * avoids freezing while desktop keeps extension filtering.
 */
export function getApkFileAccept(): string {
  return isMobileAppEnvironment()
    ? '*/*'
    : '.apk,.aab,.zip,.apks,application/vnd.android.package-archive,application/zip,application/octet-stream';
}

/** Same safe MIME behavior for importing `.sqlite` / `.db` database snapshots on mobile. */
export function getSqliteFileAccept(): string {
  return isMobileAppEnvironment()
    ? '*/*'
    : '.sqlite,.sqlite3,.db,application/x-sqlite3,application/octet-stream';
}
