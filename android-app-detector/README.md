# Android WebView Installed-App Detector

Minimal Kotlin bridge that detects whether allowlisted Android packages are installed inside a WebView wrapper without `QUERY_ALL_PACKAGES`.

## Files
- `AndroidManifest.xml` — Declares only the target store package names inside `<queries>`.
- `InstalledAppsBridge.kt` — `@JavascriptInterface` bridge using `PackageManager` safely across API levels (`PackageInfoFlags.of(0L)` on Android 13 / API 33+, legacy int flags below API 33).
- `MainActivity.kt` — Minimal WebView host registering the bridge on `window.BuildShelfNative` with origin validation.

## JavaScript Contract
- **Sync check:** `window.BuildShelfNative.checkInstalledPackages(JSON.stringify(packageNames))`  
  Returns JSON string: `{"com.buildshelf.folionotes":true,"com.buildshelf.gitdeck":false}`
- **Async scan:** `window.BuildShelfNative.scanInstalledPackages(JSON.stringify(packageNames))`  
  Dispatches `window` event `buildshelf:installed-apps` with `event.detail` set to the `{ [packageName]: boolean }` map.
- **Full allowlist scan:** `window.BuildShelfNative.scanAllDeclaredPackages()`  
  Uses `getInstalledPackages()` safely across API levels (scoped by Android 11+ to `<queries>`) and returns `{ [packageName]: boolean }`.

## Keeping in Sync
Whenever a new app package is added to the store catalog, add its package name to both `<queries>` in `AndroidManifest.xml` and `TARGET_PACKAGES` in `MainActivity.kt`.
