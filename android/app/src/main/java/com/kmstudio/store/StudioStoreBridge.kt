package com.kmstudio.store

import android.Manifest
import android.app.Activity
import android.app.DownloadManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Focused @JavascriptInterface bridge connecting KM Studio Store's web UI
 * to native Android capabilities:
 *  - Scoped installed package detection & version checks (<queries>, no QUERY_ALL_PACKAGES)
 *  - Direct app launching via getLaunchIntentForPackage()
 *  - Play-Store-style PackageInstaller.Session streaming installs & updates
 *    (requests update ownership on API 34+ & USER_ACTION_NOT_REQUIRED on API 31+)
 *  - Native DownloadManager fallback + FileProvider install handoff
 *  - Native Android notifications for followed app updates
 *  - Saving exported files (.sqlite, .sql, manifests) to the device Downloads folder
 *  - Optional screen wake-lock during active downloads
 */
class StudioStoreBridge(
    private val activity: Activity,
    private val webView: WebView,
    allowedPackages: Set<String>,
    allowedOrigins: Set<String>,
    private val onLaunchGoogleSignIn: (String) -> Unit = {},
    private val onSignOutGoogle: (String) -> Unit = {},
    private val onCheckBiometricAvailable: () -> Boolean = { false },
    private val onLaunchBiometric: (String, String, String) -> Unit = { _, _, _ -> },
    private val onLaunchFolderPicker: (String) -> Unit = {},
    private val onSetSystemBarTheme: ((Boolean) -> Unit)? = null,
) {
    private val appContext: Context = activity.applicationContext
    private val packageManager: PackageManager = appContext.packageManager
    private val mainHandler = Handler(Looper.getMainLooper())
    private val executor: ExecutorService = Executors.newCachedThreadPool()
    private val trackedApkDownloads = ConcurrentHashMap<Long, String>()

    private val allowedPackageSet: Set<String> = allowedPackages
        .map { it.trim().lowercase() }
        .filter { PACKAGE_NAME_REGEX.matches(it) }
        .toSet()

    private val allowedOriginSet: Set<String> = allowedOrigins
        .mapNotNull { normalizeOrigin(it) }
        .toSet()

    @Volatile
    private var originAllowed: Boolean = true

    init {
        ensureNotificationChannel()
        restoreTrackedApkDownloads()
    }

    @JavascriptInterface
    fun hasFolderPicker(): Boolean {
        return originAllowed
    }

    @JavascriptInterface
    fun pickDownloadFolder(requestId: String): Boolean {
        if (!originAllowed) {
            dispatchFolderPickerResult(requestId, null)
            return false
        }
        val cleanId = requestId.trim()
        mainHandler.post {
            onLaunchFolderPicker(cleanId)
        }
        return true
    }

    fun dispatchFolderPickerResult(requestId: String, path: String?) {
        val payload = JSONObject().apply {
            put("requestId", requestId)
            if (path != null) put("path", path)
            put("cancelled", path == null)
        }.toString()
        mainHandler.post {
            if (!isOriginAllowed(webView.url)) return@post
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('$JS_FOLDER_PICKER_RESULT_EVENT', { detail: $payload }));",
                null
            )
        }
    }

    fun updateCurrentUrl(url: String?) {
        if (url.isNullOrBlank()) return
        originAllowed = isOriginAllowed(url)
    }

    @JavascriptInterface
    fun getAppVersion(): String {
        return try {
            getPackageInfoSafe(appContext.packageName)?.versionName ?: "3.1.0"
        } catch (_: Throwable) {
            "3.1.0"
        }
    }

    @JavascriptInterface
    fun signInWithGoogle(webClientId: String) {
        if (!originAllowed) return
        val cleanId = webClientId.trim()
        mainHandler.post { onLaunchGoogleSignIn(cleanId) }
    }

    @JavascriptInterface
    fun signOutGoogle(webClientId: String) {
        if (!originAllowed) return
        val cleanId = webClientId.trim()
        mainHandler.post { onSignOutGoogle(cleanId) }
    }

    @JavascriptInterface
    fun openExternalUrl(url: String): Boolean {
        if (!originAllowed) return false
        val trimmed = url.trim()
        val uri = try {
            Uri.parse(trimmed)
        } catch (_: Throwable) {
            return false
        }
        if (uri.scheme?.lowercase() != "https") return false
        return try {
            val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            appContext.startActivity(intent)
            true
        } catch (_: Throwable) {
            false
        }
    }

    fun dispatchGoogleAuthResult(
        idToken: String?,
        email: String?,
        displayName: String?,
        photoUrl: String?,
        error: String?,
        code: Int? = null,
    ) {
        val payload = JSONObject().apply {
            if (!idToken.isNullOrBlank()) put("idToken", idToken)
            if (!email.isNullOrBlank()) put("email", email)
            if (!displayName.isNullOrBlank()) put("displayName", displayName)
            if (!photoUrl.isNullOrBlank()) put("photoUrl", photoUrl)
            if (!error.isNullOrBlank()) put("error", error)
            if (code != null) put("code", code)
        }.toString()
        mainHandler.post {
            if (!isOriginAllowed(webView.url)) return@post
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('$JS_GOOGLE_AUTH_RESULT_EVENT', { detail: $payload }));",
                null
            )
        }
    }

    @JavascriptInterface
    fun isBiometricAvailable(): Boolean {
        if (!originAllowed) return false
        return try {
            onCheckBiometricAvailable()
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun authenticateBiometric(requestId: String, title: String, subtitle: String) {
        if (!originAllowed) {
            dispatchBiometricResult(requestId, false, "Origin not allowed.", true)
            return
        }
        mainHandler.post {
            onLaunchBiometric(requestId, title, subtitle)
        }
    }

    fun dispatchBiometricResult(
        requestId: String,
        success: Boolean,
        error: String?,
        unavailable: Boolean,
    ) {
        val payload = JSONObject().apply {
            put("requestId", requestId)
            put("success", success)
            put("unavailable", unavailable)
            if (!error.isNullOrBlank()) put("error", error)
        }.toString()
        mainHandler.post {
            if (!isOriginAllowed(webView.url)) return@post
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('$JS_BIOMETRIC_RESULT_EVENT', { detail: $payload }));",
                null
            )
        }
    }

    @JavascriptInterface
    fun getSystemTheme(): String {
        return try {
            val nightModeFlags = appContext.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
            if (nightModeFlags == Configuration.UI_MODE_NIGHT_YES) "dark" else "light"
        } catch (_: Throwable) {
            "light"
        }
    }

    fun dispatchSystemThemeChanged() {
        val theme = getSystemTheme()
        val payload = JSONObject().apply {
            put("theme", theme)
        }.toString()
        mainHandler.post {
            if (!isOriginAllowed(webView.url)) return@post
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('$JS_SYSTEM_THEME_EVENT', { detail: $payload }));",
                null
            )
        }
    }

    @JavascriptInterface
    fun setSystemBarTheme(isDark: Boolean) {
        val callback = onSetSystemBarTheme ?: return
        mainHandler.post {
            if (!isOriginAllowed(webView.url)) return@post
            try {
                callback(isDark)
            } catch (_: Throwable) {
                // Non-fatal on older ROMs
            }
        }
    }

    @JavascriptInterface
    fun getPermissionsStatus(): String {
        val notificationsGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ActivityCompat.checkSelfPermission(
                appContext,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
        val canInstallPackages = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                packageManager.canRequestPackageInstalls()
            } catch (_: Throwable) {
                false
            }
        } else {
            true
        }
        val storageNeeded = Build.VERSION.SDK_INT <= Build.VERSION_CODES.S_V2
        val storageGranted = if (storageNeeded) {
            ActivityCompat.checkSelfPermission(
                appContext,
                Manifest.permission.WRITE_EXTERNAL_STORAGE
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
        val allGranted = notificationsGranted && canInstallPackages && storageGranted
        return JSONObject().apply {
            put("isAndroid", true)
            put("notificationsGranted", notificationsGranted)
            put("canInstallPackages", canInstallPackages)
            put("storageNeeded", storageNeeded)
            put("storageGranted", storageGranted)
            put("allGranted", allGranted)
        }.toString()
    }

    @JavascriptInterface
    fun requestAllPermissions() {
        if (!originAllowed) return
        val toRequest = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ActivityCompat.checkSelfPermission(
                appContext,
                Manifest.permission.POST_NOTIFICATIONS
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            toRequest.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.S_V2 &&
            ActivityCompat.checkSelfPermission(
                appContext,
                Manifest.permission.WRITE_EXTERNAL_STORAGE
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            toRequest.add(Manifest.permission.WRITE_EXTERNAL_STORAGE)
            toRequest.add(Manifest.permission.READ_EXTERNAL_STORAGE)
        }
        if (toRequest.isNotEmpty()) {
            mainHandler.post {
                try {
                    ActivityCompat.requestPermissions(
                        activity,
                        toRequest.toTypedArray(),
                        REQ_ALL_PERMISSIONS
                    )
                } catch (_: Throwable) {
                    dispatchPermissionsUpdated()
                }
            }
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !packageManager.canRequestPackageInstalls()
        ) {
            openInstallUnknownAppsSettings()
        } else {
            dispatchPermissionsUpdated()
        }
    }

    @JavascriptInterface
    fun openInstallUnknownAppsSettings(): Boolean {
        if (!originAllowed) return false
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true
        return try {
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${appContext.packageName}")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            mainHandler.post {
                try {
                    if (intent.resolveActivity(packageManager) != null) {
                        appContext.startActivity(intent)
                    }
                } catch (_: Throwable) {
                    // Ignore
                }
            }
            true
        } catch (_: Throwable) {
            false
        }
    }

    fun dispatchPermissionsUpdated() {
        val statusJson = getPermissionsStatus()
        mainHandler.post {
            if (!isOriginAllowed(webView.url)) return@post
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('$JS_PERMISSIONS_UPDATED_EVENT', { detail: $statusJson }));",
                null
            )
        }
    }

    @JavascriptInterface
    fun requestNotificationPermission() {
        if (!originAllowed) return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ActivityCompat.checkSelfPermission(
                    appContext,
                    Manifest.permission.POST_NOTIFICATIONS
                ) != PackageManager.PERMISSION_GRANTED
            ) {
                mainHandler.post {
                    ActivityCompat.requestPermissions(
                        activity,
                        arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                        REQ_POST_NOTIFICATIONS
                    )
                }
            }
        }
    }

    private fun loadNotificationLargeIcon(): Bitmap? {
        return try {
            BitmapFactory.decodeResource(appContext.resources, R.drawable.ic_notification_large)
        } catch (_: Throwable) {
            null
        }
    }

    private fun buildNotification(
        channelId: String,
        title: String,
        body: String,
        pendingIntent: PendingIntent,
    ) = NotificationCompat.Builder(appContext, channelId)
        .setSmallIcon(R.drawable.ic_stat_studio_store)
        .setColor(NOTIFICATION_ACCENT_COLOR)
        .setContentTitle(title)
        .setContentText(body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        .setPriority(NotificationCompat.PRIORITY_DEFAULT)
        .setAutoCancel(true)
        .setContentIntent(pendingIntent)
        .apply {
            loadNotificationLargeIcon()?.let { setLargeIcon(it) }
        }
        .build()

    @JavascriptInterface
    fun notifyAppUpdate(appId: String, title: String, body: String, packageName: String): Boolean {
        if (!originAllowed) return false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ActivityCompat.checkSelfPermission(
                appContext,
                Manifest.permission.POST_NOTIFICATIONS
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            return false
        }
        return try {
            ensureNotificationChannel()
            val launchIntent = Intent(appContext, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra("open_section", "updates")
                putExtra("app_id", appId)
                putExtra("package_name", packageName)
            }
            val pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            val pendingIntent = PendingIntent.getActivity(
                appContext,
                appId.hashCode(),
                launchIntent,
                pendingFlags
            )
            val notification = buildNotification(
                channelId = UPDATES_CHANNEL_ID,
                title = title.ifBlank { "App update available" },
                body = body.ifBlank { "Tap to update in KM Studio Store." },
                pendingIntent = pendingIntent,
            )
            NotificationManagerCompat.from(appContext).notify(appId.hashCode(), notification)
            true
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun notifyNewApp(appId: String, title: String, body: String): Boolean {
        if (!originAllowed) return false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ActivityCompat.checkSelfPermission(
                appContext,
                Manifest.permission.POST_NOTIFICATIONS
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            return false
        }
        return try {
            ensureNotificationChannel()
            val launchIntent = Intent(appContext, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra("open_section", "apps")
                putExtra("app_id", appId)
            }
            val pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            val notificationId = "new-app:$appId".hashCode()
            val pendingIntent = PendingIntent.getActivity(
                appContext,
                notificationId,
                launchIntent,
                pendingFlags
            )
            val notification = buildNotification(
                channelId = NEW_APPS_CHANNEL_ID,
                title = title.ifBlank { "New app available" },
                body = body.ifBlank { "Open KM Studio Store to check it out." },
                pendingIntent = pendingIntent,
            )
            NotificationManagerCompat.from(appContext).notify(notificationId, notification)
            true
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun checkInstalledPackages(packageNamesJson: String): String {
        if (!originAllowed) return "{}"
        val requested = parseRequestedPackages(packageNamesJson)
        if (requested.isEmpty()) return "{}"
        return buildDetectionMap(requested).toString()
    }

    @JavascriptInterface
    fun scanInstalledPackages(packageNamesJson: String) {
        if (!originAllowed) return
        val requested = parseRequestedPackages(packageNamesJson)
        if (requested.isEmpty()) return

        executor.execute {
            val resultJson = buildDetectionMap(requested).toString()
            mainHandler.post {
                if (!isOriginAllowed(webView.url)) return@post
                val js = """
                    (function() {
                      try {
                        window.dispatchEvent(new CustomEvent('$JS_EVENT_NAME', { detail: $resultJson }));
                      } catch (e) {}
                    })();
                """.trimIndent()
                webView.evaluateJavascript(js, null)
            }
        }
    }

    @JavascriptInterface
    fun scanAllDeclaredPackages(): String {
        if (!originAllowed) return "{}"
        val installedSet = getInstalledPackagesSafe()
            .map { it.packageName.lowercase() }
            .toSet()

        val result = JSONObject()
        for (pkg in allowedPackageSet) {
            result.put(pkg, pkg in installedSet)
        }
        return result.toString()
    }

    @JavascriptInterface
    fun getInstalledVersions(packageNamesJson: String): String {
        if (!originAllowed) return "{}"
        val requested = parseRequestedPackages(packageNamesJson)
        if (requested.isEmpty()) return "{}"
        val result = JSONObject()
        for (pkg in requested) {
            val ver = getPackageInfoSafe(pkg)?.versionName?.trim().orEmpty()
            if (ver.isNotEmpty()) {
                result.put(pkg, ver)
            }
        }
        return result.toString()
    }

    private fun isAllowedOrInstalledPackage(pkg: String): Boolean {
        return pkg in allowedPackageSet || isStoreInstalledPackage(pkg)
    }

    private fun isStoreInstalledPackage(pkg: String): Boolean {
        return try {
            val prefs = appContext.getSharedPreferences(PREFS_INSTALLED_PKGS, Context.MODE_PRIVATE)
            prefs.getBoolean(pkg, false)
        } catch (_: Throwable) {
            false
        }
    }

    private fun recordStoreInstalledPackage(pkg: String) {
        val clean = pkg.trim().lowercase()
        if (clean.isEmpty() || !PACKAGE_NAME_REGEX.matches(clean)) return
        try {
            val prefs = appContext.getSharedPreferences(PREFS_INSTALLED_PKGS, Context.MODE_PRIVATE)
            prefs.edit().putBoolean(clean, true).apply()
        } catch (_: Throwable) {
            // Ignore
        }
    }

    private fun removeStoreInstalledPackage(pkg: String) {
        val clean = pkg.trim().lowercase()
        if (clean.isEmpty()) return
        try {
            val prefs = appContext.getSharedPreferences(PREFS_INSTALLED_PKGS, Context.MODE_PRIVATE)
            prefs.edit().remove(clean).apply()
        } catch (_: Throwable) {
            // Ignore
        }
    }

    private fun resolveInstalledPackageName(rawPackageName: String): String? {
        val trimmed = rawPackageName.trim()
        if (trimmed.isEmpty() || !PACKAGE_NAME_ANY_CASE_REGEX.matches(trimmed)) return null
        if (getPackageInfoSafe(trimmed) != null) return trimmed
        val lower = trimmed.lowercase()
        if (lower != trimmed && getPackageInfoSafe(lower) != null) return lower
        // Case-insensitive search across visible installed packages
        val match = getInstalledPackagesSafe().firstOrNull {
            it.packageName.equals(trimmed, ignoreCase = true)
        }
        return match?.packageName
    }

    @JavascriptInterface
    fun getInstalledVersion(packageName: String): String {
        if (!originAllowed) return ""
        val pkg = resolveInstalledPackageName(packageName) ?: return ""
        return getPackageInfoSafe(pkg)?.versionName?.trim().orEmpty()
    }

    @JavascriptInterface
    fun openApp(packageName: String): Boolean {
        if (!originAllowed) return false
        val trimmed = packageName.trim()
        if (!PACKAGE_NAME_ANY_CASE_REGEX.matches(trimmed)) return false
        val candidates = linkedSetOf(trimmed, trimmed.lowercase())
        resolveInstalledPackageName(trimmed)?.let { candidates.add(it) }

        for (pkg in candidates) {
            try {
                var launchIntent = packageManager.getLaunchIntentForPackage(pkg)
                if (launchIntent == null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    launchIntent = packageManager.getLeanbackLaunchIntentForPackage(pkg)
                }
                if (launchIntent == null) {
                    val queryIntent = Intent(Intent.ACTION_MAIN).apply {
                        addCategory(Intent.CATEGORY_LAUNCHER)
                        setPackage(pkg)
                    }
                    val resolved = packageManager.queryIntentActivities(queryIntent, 0).firstOrNull()
                    if (resolved?.activityInfo != null) {
                        launchIntent = Intent(Intent.ACTION_MAIN).apply {
                            addCategory(Intent.CATEGORY_LAUNCHER)
                            setClassName(resolved.activityInfo.packageName, resolved.activityInfo.name)
                        }
                    }
                }
                if (launchIntent != null) {
                    launchIntent.addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED
                    )
                    try {
                        activity.startActivity(launchIntent)
                    } catch (_: Throwable) {
                        appContext.startActivity(launchIntent)
                    }
                    return true
                }
            } catch (_: Throwable) {
                // Try next candidate
            }
        }
        return false
    }

    @JavascriptInterface
    fun openAppSettings(packageName: String): Boolean {
        if (!originAllowed) return false
        val pkg = resolveInstalledPackageName(packageName) ?: packageName.trim()
        if (!PACKAGE_NAME_ANY_CASE_REGEX.matches(pkg)) return false
        return try {
            val intent = Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:$pkg")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            try {
                activity.startActivity(intent)
            } catch (_: Throwable) {
                appContext.startActivity(intent)
            }
            true
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun uninstallApp(packageName: String): Boolean {
        return uninstallAppForApp("", packageName)
    }

    @JavascriptInterface
    fun uninstallAppForApp(appId: String, packageName: String): Boolean {
        if (!originAllowed) return false
        val trimmed = packageName.trim()
        if (!PACKAGE_NAME_ANY_CASE_REGEX.matches(trimmed)) return false
        val pkg = resolveInstalledPackageName(trimmed) ?: trimmed
        val cleanAppId = appId.trim()
        return try {
            val deleteIntent = Intent(Intent.ACTION_DELETE, Uri.parse("package:$pkg")).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                putExtra(Intent.EXTRA_RETURN_RESULT, true)
            }
            mainHandler.post {
                try {
                    activity.startActivity(deleteIntent)
                } catch (_: Throwable) {
                    try {
                        @Suppress("DEPRECATION")
                        val fallback = Intent(Intent.ACTION_UNINSTALL_PACKAGE, Uri.parse("package:$pkg")).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        appContext.startActivity(fallback)
                    } catch (_: Throwable) {
                        dispatchUninstallComplete(pkg, false, "Could not open system uninstaller.", cleanAppId)
                    }
                }
            }
            true
        } catch (_: Throwable) {
            false
        }
    }

    fun handlePackageRemoved(packageName: String) {
        val clean = packageName.trim()
        if (clean.isEmpty()) return
        removeStoreInstalledPackage(clean)
        dispatchUninstallComplete(clean, true, "App uninstalled.", "")
    }

    fun dispatchUninstallComplete(
        packageName: String,
        success: Boolean,
        message: String,
        appId: String = "",
    ) {
        val payload = JSONObject().apply {
            put("packageName", packageName)
            if (appId.isNotEmpty()) put("appId", appId)
            put("success", success)
            put("message", message)
        }.toString()
        mainHandler.post {
            if (!isOriginAllowed(webView.url)) return@post
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('$JS_UNINSTALL_COMPLETE_EVENT', { detail: $payload }));",
                null
            )
        }
    }

    /**
     * Streams an HTTPS APK directly into Android's PackageInstaller.Session so updates
     * work Play-Store-style without asking users to find and tap downloaded APK files.
     * On Android 12+ (API 31+) sets USER_ACTION_NOT_REQUIRED; on Android 14+ (API 34+)
     * requests update ownership so subsequent updates from KM Studio Store install silently.
     */
    @JavascriptInterface
    fun installOrUpdateApk(url: String, packageName: String, appTitle: String): Boolean {
        return installOrUpdateApkForApp(url, "", packageName, appTitle)
    }

    @JavascriptInterface
    fun installOrUpdateApkForApp(
        url: String,
        appId: String,
        packageName: String,
        appTitle: String,
    ): Boolean {
        if (!originAllowed) return false
        val normalizedUrl = normalizeApkUrl(url.trim())
        if (!normalizedUrl.startsWith("https://", ignoreCase = true)) {
            dispatchInstallComplete(
                packageName.trim().lowercase(),
                false,
                "Only HTTPS APK download links are supported.",
                appId.trim(),
                ""
            )
            return true
        }
        val cleanAppId = appId.trim()
        val cleanPkg = packageName.trim().lowercase()
        val hasValidPkg = PACKAGE_NAME_REGEX.matches(cleanPkg)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !packageManager.canRequestPackageInstalls()
        ) {
            mainHandler.post {
                try {
                    val settingsIntent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:${appContext.packageName}")
                    ).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    if (settingsIntent.resolveActivity(packageManager) != null) {
                        appContext.startActivity(settingsIntent)
                    }
                } catch (_: Throwable) {
                    // Ignore
                }
            }
            dispatchInstallComplete(
                if (hasValidPkg) cleanPkg else "",
                false,
                "Allow KM Studio Store to install unknown apps in Settings, then tap Install again.",
                cleanAppId,
                ""
            )
            return true
        }

        executor.execute {
            streamApkIntoPackageInstaller(
                apkUrl = normalizedUrl,
                appId = cleanAppId,
                targetPkg = if (hasValidPkg) cleanPkg else "",
                appTitle = appTitle
            )
        }
        return true
    }

    private fun normalizeApkUrl(rawUrl: String): String {
        val trimmed = rawUrl.trim()
        if (trimmed.startsWith("/api/drive/download/", ignoreCase = true)) {
            return "https://ais-pre-xxlwquuwrvf7yhsr6qnh6v-734966080533.europe-west2.run.app$trimmed"
        }
        val githubBlob = Regex("^https://github\\.com/([^/]+)/([^/]+)/blob/([^/]+)/(.+)$", RegexOption.IGNORE_CASE)
        val match = githubBlob.matchEntire(trimmed)
        if (match != null) {
            val (owner, repo, branch, path) = match.destructured
            return "https://raw.githubusercontent.com/$owner/$repo/$branch/$path"
        }
        val driveId = extractGoogleDriveId(trimmed)
        if (driveId != null && !trimmed.contains("/api/drive/download/", ignoreCase = true)) {
            val rk = extractGoogleDriveResourceKey(trimmed)
            val rkSuffix = if (!rk.isNullOrBlank()) "&resourcekey=$rk" else ""
            return "https://drive.usercontent.google.com/download?id=$driveId&export=download&confirm=t$rkSuffix"
        }
        if (trimmed.contains("dropbox.com/", ignoreCase = true)) {
            return try {
                val uri = Uri.parse(trimmed)
                val builder = uri.buildUpon().clearQuery()
                for (name in uri.queryParameterNames) {
                    if (!name.equals("dl", ignoreCase = true)) {
                        uri.getQueryParameter(name)?.let { builder.appendQueryParameter(name, it) }
                    }
                }
                builder.appendQueryParameter("dl", "1")
                builder.build().toString()
            } catch (_: Throwable) {
                trimmed
            }
        }
        return trimmed
    }

    private fun extractGoogleDriveResourceKey(url: String): String? {
        return Regex("[?&]resource[kK]ey=([a-zA-Z0-9_-]{4,128})").find(url)?.groupValues?.getOrNull(1)
    }

    private fun extractGoogleDriveId(url: String): String? {
        val lower = url.lowercase()
        if (!lower.contains("drive.google.com") &&
            !lower.contains("drive.usercontent.google.com") &&
            !lower.contains("docs.google.com") &&
            !lower.contains(".googleusercontent.com") &&
            !lower.contains("/api/drive/download/")
        ) {
            return null
        }
        Regex("/api/drive/download/([a-zA-Z0-9_-]{10,128})").find(url)?.groupValues?.getOrNull(1)?.let { return it }
        Regex("/file/d/([a-zA-Z0-9_-]{10,128})").find(url)?.groupValues?.getOrNull(1)?.let { return it }
        Regex("[?&]id=([a-zA-Z0-9_-]{10,128})").find(url)?.groupValues?.getOrNull(1)?.let { return it }
        return null
    }

    private fun isGoogleDriveHost(host: String?): Boolean {
        val h = host?.lowercase().orEmpty()
        return h == "drive.google.com" ||
            h == "drive.usercontent.google.com" ||
            h == "docs.google.com" ||
            h.endsWith(".googleusercontent.com")
    }

    private fun decodeBasicHtmlEntities(input: String): String {
        return input
            .replace("&amp;", "&")
            .replace("&quot;", "\"")
            .replace("&#39;", "'")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
    }

    private fun extractDriveConfirmUrlFromHtml(html: String): String? {
        val formRegex = Regex(
            "<form[^>]*id=[\"']download-form[\"'][^>]*action=[\"']([^\"']+)[\"'][^>]*>([\\s\\S]*?)</form>",
            RegexOption.IGNORE_CASE
        )
        val formMatch = formRegex.find(html)
        if (formMatch != null) {
            val actionUrl = decodeBasicHtmlEntities(formMatch.groupValues[1])
            val formBody = formMatch.groupValues[2]
            return try {
                val baseUri = Uri.parse(actionUrl)
                if (!isGoogleDriveHost(baseUri.host)) return null
                val params = linkedMapOf<String, String>()
                for (name in baseUri.queryParameterNames) {
                    params[name] = baseUri.getQueryParameter(name).orEmpty()
                }
                val inputRegex = Regex("<input[^>]*type=[\"']hidden[\"'][^>]*>", RegexOption.IGNORE_CASE)
                val nameRegex = Regex("name=[\"']([^\"']+)[\"']", RegexOption.IGNORE_CASE)
                val valueRegex = Regex("value=[\"']([^\"']*)[\"']", RegexOption.IGNORE_CASE)
                for (m in inputRegex.findAll(formBody)) {
                    val tag = m.value
                    val n = nameRegex.find(tag)?.groupValues?.getOrNull(1) ?: continue
                    val v = decodeBasicHtmlEntities(valueRegex.find(tag)?.groupValues?.getOrNull(1).orEmpty())
                    params[n] = v
                }
                if (!params.containsKey("confirm")) {
                    params["confirm"] = "t"
                }
                val builder = baseUri.buildUpon().clearQuery()
                for ((k, v) in params) {
                    builder.appendQueryParameter(k, v)
                }
                builder.build().toString()
            } catch (_: Throwable) {
                null
            }
        }
        val hrefRegex = Regex(
            "href=[\"'](https://drive(?:\\.usercontent)?\\.google\\.com/[^\"']*confirm=[^\"']+)[\"']",
            RegexOption.IGNORE_CASE
        )
        return hrefRegex.find(html)?.groupValues?.getOrNull(1)?.let { decodeBasicHtmlEntities(it) }
    }

    private fun readErrorStreamSnippet(conn: HttpURLConnection): String {
        return try {
            val stream = conn.errorStream ?: conn.inputStream ?: return ""
            stream.bufferedReader(Charsets.UTF_8).use { reader ->
                val buf = CharArray(8192)
                val len = reader.read(buf)
                if (len > 0) String(buf, 0, len) else ""
            }
        } catch (_: Throwable) {
            ""
        }
    }

    private fun streamApkIntoPackageInstaller(
        apkUrl: String,
        appId: String,
        targetPkg: String,
        appTitle: String,
    ) {
        var session: PackageInstaller.Session? = null
        var connection: HttpURLConnection? = null
        var tempApkFile: File? = null
        val cookieJar = mutableMapOf<String, String>()
        try {
            dispatchInstallProgress(targetPkg, 0, "downloading", appId)
            val candidateUrls = linkedSetOf(apkUrl)
            val driveId = extractGoogleDriveId(apkUrl)
            if (driveId != null) {
                val rk = extractGoogleDriveResourceKey(apkUrl)
                val rkSuffix = if (!rk.isNullOrBlank()) "&resourcekey=$rk" else ""
                val rkQuery = if (!rk.isNullOrBlank()) "?resourcekey=$rk" else ""
                candidateUrls.add("https://drive.usercontent.google.com/download?id=$driveId&export=download&confirm=t$rkSuffix")
                candidateUrls.add("https://drive.google.com/uc?export=download&confirm=t&id=$driveId$rkSuffix")
                candidateUrls.add("https://drive.google.com/uc?export=download&id=$driveId$rkSuffix")
                candidateUrls.add("https://ais-pre-xxlwquuwrvf7yhsr6qnh6v-734966080533.europe-west2.run.app/api/drive/download/$driveId$rkQuery")
            }

            var activeConnection: HttpURLConnection? = null
            var lastResponseCode = 0
            for (candidateUrl in candidateUrls) {
                cookieJar.clear()
                val attemptConn = openHttpsConnectionWithRedirects(candidateUrl, 8, cookieJar)
                val code = attemptConn.responseCode
                lastResponseCode = code
                if (code in 200..299) {
                    activeConnection = attemptConn
                    break
                }
                if ((code == 403 || code == 404) && candidateUrl != candidateUrls.last()) {
                    attemptConn.disconnect()
                    continue
                }
                connection = attemptConn
                break
            }

            if (activeConnection == null) {
                val errConn = connection
                if (errConn != null) {
                    val errType = errConn.contentType?.lowercase().orEmpty()
                    if (errType.contains("application/json")) {
                        val body = readErrorStreamSnippet(errConn)
                        val serverMsg = try {
                            JSONObject(body).optString("error", "").trim()
                        } catch (_: Throwable) {
                            ""
                        }
                        if (serverMsg.isNotEmpty()) {
                            throw IllegalStateException(serverMsg)
                        }
                    }
                }
                if (lastResponseCode == 404) {
                    throw IllegalStateException(
                        "APK file not found (HTTP 404). Verify the download link or re-upload the APK in Admin Studio."
                    )
                }
                throw IllegalStateException("Download server returned HTTP $lastResponseCode.")
            }
            connection = activeConnection

            val contentType = connection.contentType?.lowercase().orEmpty()
            if (contentType.contains("application/json")) {
                val body = readErrorStreamSnippet(connection)
                val serverMsg = try {
                    JSONObject(body).optString("error", "").trim()
                } catch (_: Throwable) {
                    ""
                }
                if (serverMsg.isNotEmpty()) {
                    throw IllegalStateException(serverMsg)
                }
                throw IllegalStateException(
                    "That download link returned a webpage or API response instead of an APK binary. Use a direct HTTPS .apk link."
                )
            }
            if (contentType.contains("text/html")) {
                val body = readErrorStreamSnippet(connection)
                if (body.contains("accounts.google.com", ignoreCase = true) ||
                    body.contains("ServiceLogin", ignoreCase = true) ||
                    body.contains("You need access", ignoreCase = true)
                ) {
                    throw IllegalStateException(
                        "This APK is private in Google Drive. Share it as 'Anyone with the link' or click Authorize for all users in Admin Studio."
                    )
                }
                throw IllegalStateException(
                    "That download link returned a webpage or browser check instead of an APK binary. Use a direct HTTPS .apk link."
                )
            }

            val totalBytes = connection.contentLengthLong
            val cacheDir = File(appContext.cacheDir, "apk_installs")
            if (!cacheDir.exists()) cacheDir.mkdirs()
            val safeFilePrefix = (appId.ifBlank { "app" }).replace(Regex("[^a-zA-Z0-9_-]"), "_")
            val apkFile = File(cacheDir, "${safeFilePrefix}_${System.currentTimeMillis()}.apk")
            tempApkFile = apkFile

            var downloaded = 0L
            val downloadStartMs = System.currentTimeMillis()
            var lastEmit = 0L
            var lastSpeedSampleMs = downloadStartMs
            var lastSpeedSampleBytes = 0L
            var smoothedSpeedBps = 0L
            val safeTotalBytes = if (totalBytes > 0L) totalBytes else 0L
            dispatchInstallProgress(targetPkg, 0, "downloading", appId, 0L, safeTotalBytes, 0L, -1)
            connection.inputStream.use { input ->
                FileOutputStream(apkFile).use { out ->
                    val buffer = ByteArray(64 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read == -1) break
                        out.write(buffer, 0, read)
                        downloaded += read
                        val now = System.currentTimeMillis()
                        if (now - lastEmit >= 150L || (safeTotalBytes > 0L && downloaded >= safeTotalBytes)) {
                            lastEmit = now
                            val sampleElapsedMs = (now - lastSpeedSampleMs).coerceAtLeast(1L)
                            val deltaBytes = (downloaded - lastSpeedSampleBytes).coerceAtLeast(0L)
                            val instantBps = (deltaBytes * 1000L) / sampleElapsedMs
                            smoothedSpeedBps = if (smoothedSpeedBps <= 0L) {
                                val overallMs = (now - downloadStartMs).coerceAtLeast(1L)
                                (downloaded * 1000L) / overallMs
                            } else {
                                ((smoothedSpeedBps * 6L) + (instantBps * 4L)) / 10L
                            }
                            if (sampleElapsedMs >= 400L) {
                                lastSpeedSampleMs = now
                                lastSpeedSampleBytes = downloaded
                            }
                            val pct = if (safeTotalBytes > 0L) {
                                ((downloaded * 90L) / safeTotalBytes).toInt().coerceIn(0, 90)
                            } else {
                                (downloaded / (1024L * 512L)).toInt().coerceIn(5, 85)
                            }
                            val etaSec = if (safeTotalBytes > downloaded && smoothedSpeedBps > 0L) {
                                ((safeTotalBytes - downloaded) / smoothedSpeedBps).toInt().coerceAtLeast(0)
                            } else {
                                -1
                            }
                            dispatchInstallProgress(
                                targetPkg,
                                pct,
                                "downloading",
                                appId,
                                downloaded,
                                safeTotalBytes,
                                smoothedSpeedBps,
                                etaSec
                            )
                        }
                    }
                    out.flush()
                }
            }
            connection.disconnect()
            connection = null

            if (downloaded < 100L) {
                throw IllegalStateException("Downloaded file is too small to be a valid APK.")
            }

            // Validate real ZIP/APK magic header (PK\x03\x04) so HTML/error payloads never crash PackageInstaller
            val header = ByteArray(4)
            apkFile.inputStream().use { it.read(header) }
            val isZipMagic = header[0] == 0x50.toByte() &&
                header[1] == 0x4B.toByte() &&
                header[2] == 0x03.toByte() &&
                header[3] == 0x04.toByte()
            if (!isZipMagic) {
                throw IllegalStateException(
                    "The downloaded file is not a valid APK. Make sure the URL points directly to the .apk file."
                )
            }

            // Read the APK's ACTUAL manifest package name so setAppPackageName never mismatches!
            val archiveInfo = try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    packageManager.getPackageArchiveInfo(
                        apkFile.absolutePath,
                        PackageManager.PackageInfoFlags.of(0L)
                    )
                } else {
                    @Suppress("DEPRECATION")
                    packageManager.getPackageArchiveInfo(apkFile.absolutePath, 0)
                }
            } catch (_: Throwable) {
                null
            }
            val realPkg = archiveInfo?.packageName?.trim()?.lowercase().orEmpty()
            val effectivePkg = if (realPkg.isNotEmpty()) realPkg else targetPkg

            dispatchInstallProgress(targetPkg, 94, "installing", appId, downloaded, downloaded, 0L, 0)

            val installer = packageManager.packageInstaller
            val params = PackageInstaller.SessionParams(
                PackageInstaller.SessionParams.MODE_FULL_INSTALL
            ).apply {
                if (realPkg.isNotEmpty() && PACKAGE_NAME_REGEX.matches(realPkg)) {
                    setAppPackageName(realPkg)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    setRequestUpdateOwnership(true)
                }
                setSize(apkFile.length())
            }

            val sessionId = installer.createSession(params)
            session = installer.openSession(sessionId)

            apkFile.inputStream().use { input ->
                session.openWrite(
                    if (effectivePkg.isNotEmpty()) "$effectivePkg.apk" else "package.apk",
                    0L,
                    apkFile.length()
                ).use { out ->
                    val buffer = ByteArray(64 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read == -1) break
                        out.write(buffer, 0, read)
                    }
                    session.fsync(out)
                }
            }
            session.setStagingProgress(1.0f)

            dispatchInstallProgress(targetPkg, 99, "installing", appId, downloaded, downloaded, 0L, 0)
            val receiverIntent = Intent(appContext, PackageInstallReceiver::class.java).apply {
                putExtra(PackageInstallReceiver.EXTRA_APP_ID, appId)
                putExtra(PackageInstallReceiver.EXTRA_TARGET_PACKAGE, targetPkg)
                putExtra(PackageInstallReceiver.EXTRA_REAL_PACKAGE, realPkg)
            }
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
            } else {
                PendingIntent.FLAG_UPDATE_CURRENT
            }
            val pendingIntent = PendingIntent.getBroadcast(
                appContext,
                sessionId,
                receiverIntent,
                flags
            )
            session.commit(pendingIntent.intentSender)
            session.close()
            session = null
        } catch (t: Throwable) {
            try {
                session?.abandon()
            } catch (_: Throwable) {
                // Ignore
            }
            dispatchInstallComplete(
                targetPkg,
                false,
                t.message?.take(180) ?: "Failed to install ${appTitle.ifBlank { "app" }}.",
                appId,
                ""
            )
        } finally {
            connection?.disconnect()
            try {
                tempApkFile?.delete()
            } catch (_: Throwable) {
                // Ignore
            }
        }
    }

    private fun collectResponseCookies(conn: HttpURLConnection, cookieJar: MutableMap<String, String>) {
        val headers = conn.headerFields ?: return
        for ((key, values) in headers) {
            if (key != null && key.equals("Set-Cookie", ignoreCase = true)) {
                for (raw in values) {
                    val pair = raw.substringBefore(';').trim()
                    val eqIdx = pair.indexOf('=')
                    if (eqIdx > 0) {
                        cookieJar[pair.substring(0, eqIdx).trim()] = pair.substring(eqIdx + 1).trim()
                    }
                }
            }
        }
    }

    private fun openHttpsConnectionWithRedirects(
        startUrl: String,
        maxRedirects: Int,
        cookieJar: MutableMap<String, String> = mutableMapOf(),
    ): HttpURLConnection {
        var current = startUrl
        var redirects = 0
        while (true) {
            val uri = Uri.parse(current)
            if (uri.scheme?.lowercase() != "https") {
                throw SecurityException("Only HTTPS APK downloads are allowed.")
            }
            val conn = (URL(current).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 20_000
                readTimeout = 60_000
                requestMethod = "GET"
                setRequestProperty("Accept", "application/vnd.android.package-archive,application/octet-stream,*/*")
                setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android ${Build.VERSION.RELEASE}) AppleWebKit/537.36 (KHTML, like Gecko) KMStudioStore/3.0")
                if (cookieJar.isNotEmpty()) {
                    setRequestProperty(
                        "Cookie",
                        cookieJar.entries.joinToString("; ") { "${it.key}=${it.value}" }
                    )
                }
            }
            collectResponseCookies(conn, cookieJar)
            val code = conn.responseCode
            if (code in listOf(301, 302, 303, 307, 308)) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank() || redirects >= maxRedirects) {
                    throw IllegalStateException("Too many redirects while downloading APK.")
                }
                val nextUrl = URL(URL(current), location).toString()
                val nextHost = Uri.parse(nextUrl).host?.lowercase().orEmpty()
                if (nextHost == "accounts.google.com") {
                    throw IllegalStateException(
                        "This APK is private in Google Drive. Share it as 'Anyone with the link' or click Authorize for all users in Admin Studio."
                    )
                }
                current = nextUrl
                redirects++
                continue
            }
            val respType = conn.contentType?.lowercase().orEmpty()
            if (code in 200..299 && respType.contains("text/html") && isGoogleDriveHost(uri.host)) {
                val html = try {
                    conn.inputStream.bufferedReader(Charsets.UTF_8).use { reader ->
                        val sb = StringBuilder()
                        val buf = CharArray(8192)
                        while (sb.length < 128_000) {
                            val read = reader.read(buf)
                            if (read == -1) break
                            sb.append(buf, 0, read)
                        }
                        sb.toString()
                    }
                } catch (_: Throwable) {
                    ""
                }
                conn.disconnect()
                if (html.contains("accounts.google.com", ignoreCase = true) ||
                    html.contains("ServiceLogin", ignoreCase = true) ||
                    html.contains("You need access", ignoreCase = true)
                ) {
                    throw IllegalStateException(
                        "This APK is private in Google Drive. Share it as 'Anyone with the link' or click Authorize for all users in Admin Studio."
                    )
                }
                val confirmUrl = extractDriveConfirmUrlFromHtml(html)
                if (!confirmUrl.isNullOrBlank() && redirects < maxRedirects) {
                    current = confirmUrl
                    redirects++
                    continue
                }
                val driveId = extractGoogleDriveId(current)
                if (driveId != null && !current.contains("confirm=", ignoreCase = true) && redirects < maxRedirects) {
                    current = "https://drive.usercontent.google.com/download?id=$driveId&export=download&confirm=t"
                    redirects++
                    continue
                }
                throw IllegalStateException(
                    "Google Drive returned a browser check page instead of the APK file. Verify the file is shared as 'Anyone with the link'."
                )
            }
            return conn
        }
    }

    fun dispatchInstallProgress(
        packageName: String,
        progress: Int,
        phase: String,
        appId: String = "",
        downloadedBytes: Long = 0L,
        totalBytes: Long = 0L,
        speedBps: Long = 0L,
        etaSeconds: Int = -1,
    ) {
        val payload = JSONObject().apply {
            put("packageName", packageName)
            if (appId.isNotEmpty()) put("appId", appId)
            put("progress", progress)
            put("phase", phase)
            if (downloadedBytes >= 0L) put("downloadedBytes", downloadedBytes)
            if (totalBytes >= 0L) put("totalBytes", totalBytes)
            if (speedBps >= 0L) put("speedBps", speedBps)
            if (etaSeconds >= 0) put("etaSeconds", etaSeconds)
        }.toString()
        mainHandler.post {
            if (!isOriginAllowed(webView.url)) return@post
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('$JS_INSTALL_PROGRESS_EVENT', { detail: $payload }));",
                null
            )
        }
    }

    fun dispatchInstallComplete(
        packageName: String,
        success: Boolean,
        message: String,
        appId: String = "",
        realPackageName: String = "",
    ) {
        if (success) {
            if (realPackageName.isNotEmpty()) recordStoreInstalledPackage(realPackageName)
            if (packageName.isNotEmpty()) recordStoreInstalledPackage(packageName)
        }
        val payload = JSONObject().apply {
            put("packageName", packageName)
            if (appId.isNotEmpty()) put("appId", appId)
            if (realPackageName.isNotEmpty()) put("realPackageName", realPackageName)
            put("success", success)
            put("message", message)
        }.toString()
        mainHandler.post {
            if (!isOriginAllowed(webView.url)) return@post
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('$JS_INSTALL_COMPLETE_EVENT', { detail: $payload }));",
                null
            )
        }
    }

    private fun sanitizeSubfolder(rawFolder: String?): String {
        val trimmed = (rawFolder ?: "").trim()
            .replace('\\', '/')
            .removePrefix("/")
            .removeSuffix("/")
        val stripped = trimmed.replace(Regex("^(Downloads?|storage/[^/]+/Downloads?)/?", RegexOption.IGNORE_CASE), "").trim()
        val parts = stripped.split('/').map { seg ->
            seg.replace(Regex("[\\\\/:*?\"<>|\\x00-\\x1f]"), "_").trim()
        }.filter { it.isNotEmpty() && it != "." && it != ".." }
        return if (parts.isEmpty()) "StudioStore" else parts.joinToString("/")
    }

    @JavascriptInterface
    fun downloadFile(url: String, fileName: String, title: String): Boolean {
        if (!originAllowed) return false
        return enqueueDownload(url, fileName, title, null, null)
    }

    @JavascriptInterface
    fun downloadFileToFolder(url: String, fileName: String, title: String, folderPath: String): Boolean {
        if (!originAllowed) return false
        return enqueueDownload(url, fileName, title, null, folderPath)
    }

    fun enqueueDownload(
        url: String,
        suggestedFileName: String?,
        title: String?,
        mimeType: String?,
        folderPath: String? = null,
    ): Boolean {
        val trimmed = normalizeApkUrl(url.trim())
        val uri = try {
            Uri.parse(trimmed)
        } catch (_: Throwable) {
            return false
        }
        if (uri.scheme?.lowercase() != "https") return false

        val safeName = sanitizeFileName(
            suggestedFileName?.ifBlank { null }
                ?: uri.lastPathSegment
                ?: "studio-store-download.bin"
        )
        val isApk = safeName.endsWith(".apk", ignoreCase = true) ||
            mimeType.equals(APK_MIME_TYPE, ignoreCase = true)
        val finalName = if (isApk && !safeName.endsWith(".apk", ignoreCase = true)) {
            "$safeName.apk"
        } else {
            safeName
        }

        val subFolder = sanitizeSubfolder(folderPath)
        val destinationPath = "$subFolder/$finalName"

        return try {
            val dm = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            val request = DownloadManager.Request(uri).apply {
                setTitle(title?.ifBlank { finalName } ?: finalName)
                setDescription("Downloading to $subFolder from KM Studio Store")
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setAllowedOverMetered(true)
                setAllowedOverRoaming(true)
                if (!mimeType.isNullOrBlank()) {
                    setMimeType(mimeType)
                } else if (isApk) {
                    setMimeType(APK_MIME_TYPE)
                }
                setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, destinationPath)
            }
            val downloadId = dm.enqueue(request)
            if (isApk) {
                trackedApkDownloads[downloadId] = destinationPath
                persistTrackedApkDownload(downloadId, destinationPath)
            }
            true
        } catch (_: Throwable) {
            false
        }
    }

    fun handleDownloadComplete(downloadId: Long) {
        val relativeOrFileName = trackedApkDownloads.remove(downloadId)
            ?: removePersistedTrackedApkDownload(downloadId)
            ?: return
        removePersistedTrackedApkDownload(downloadId)
        try {
            val dm = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            val query = DownloadManager.Query().setFilterById(downloadId)
            val cursor = dm.query(query) ?: return
            cursor.use { c ->
                if (!c.moveToFirst()) return
                val statusCol = c.getColumnIndex(DownloadManager.COLUMN_STATUS)
                if (statusCol == -1 || c.getInt(statusCol) != DownloadManager.STATUS_SUCCESSFUL) {
                    return
                }
            }
            val downloadedUri = dm.getUriForDownloadedFile(downloadId)
            if (downloadedUri != null) {
                mainHandler.post { launchApkInstaller(downloadedUri) }
            } else {
                val fallbackFile = File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                    relativeOrFileName
                )
                if (fallbackFile.exists()) {
                    val fileUri = FileProvider.getUriForFile(
                        appContext,
                        "${appContext.packageName}.fileprovider",
                        fallbackFile
                    )
                    mainHandler.post { launchApkInstaller(fileUri) }
                }
            }
        } catch (_: Throwable) {
            // Keep APK in Downloads on handoff error
        }
    }

    private fun trackedDownloadsPrefs() =
        appContext.getSharedPreferences(PREFS_TRACKED_DOWNLOADS, Context.MODE_PRIVATE)

    private fun persistTrackedApkDownload(downloadId: Long, fileName: String) {
        try {
            trackedDownloadsPrefs().edit().putString(downloadId.toString(), fileName).apply()
        } catch (_: Throwable) {
            // Non-fatal fallback to in-memory map
        }
    }

    private fun removePersistedTrackedApkDownload(downloadId: Long): String? {
        return try {
            val prefs = trackedDownloadsPrefs()
            val key = downloadId.toString()
            val saved = prefs.getString(key, null)
            if (saved != null) {
                prefs.edit().remove(key).apply()
            }
            saved
        } catch (_: Throwable) {
            null
        }
    }

    private fun restoreTrackedApkDownloads() {
        try {
            val all = trackedDownloadsPrefs().all
            for ((k, v) in all) {
                val id = k.toLongOrNull() ?: continue
                val name = v as? String ?: continue
                if (name.isNotBlank()) {
                    trackedApkDownloads[id] = name
                }
            }
        } catch (_: Throwable) {
            // Ignore corrupt prefs
        }
    }

    @JavascriptInterface
    fun saveBase64File(base64Data: String, fileName: String, mimeType: String): Boolean {
        return saveBase64FileToFolder(base64Data, fileName, mimeType, null)
    }

    @JavascriptInterface
    fun saveBase64FileToFolder(base64Data: String, fileName: String, mimeType: String, folderPath: String?): Boolean {
        if (!originAllowed) return false
        if (base64Data.isBlank() || base64Data.length > MAX_BASE64_LENGTH) return false
        val safeName = sanitizeFileName(fileName.ifBlank { "studio-store-export.bin" })
        val resolvedMime = mimeType.ifBlank {
            if (safeName.endsWith(".apk", ignoreCase = true)) APK_MIME_TYPE
            else "application/octet-stream"
        }
        val subFolder = sanitizeSubfolder(folderPath)

        executor.execute {
            try {
                val clean = base64Data.substringAfter("base64,", base64Data)
                val bytes = Base64.decode(clean, Base64.DEFAULT)
                val isApk = safeName.endsWith(".apk", ignoreCase = true) ||
                    resolvedMime.equals(APK_MIME_TYPE, ignoreCase = true)

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val relativeDir = "${Environment.DIRECTORY_DOWNLOADS}/$subFolder"
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                        put(MediaStore.Downloads.MIME_TYPE, resolvedMime)
                        put(MediaStore.Downloads.RELATIVE_PATH, relativeDir)
                        put(MediaStore.Downloads.IS_PENDING, 1)
                    }
                    val resolver = appContext.contentResolver
                    val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    if (uri != null) {
                        resolver.openOutputStream(uri)?.use { it.write(bytes) }
                        values.clear()
                        values.put(MediaStore.Downloads.IS_PENDING, 0)
                        resolver.update(uri, values, null, null)
                        if (isApk) {
                            mainHandler.post { launchApkInstaller(uri) }
                        }
                    }
                } else {
                    val baseDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                    val targetDir = File(baseDir, subFolder)
                    if (!targetDir.exists()) targetDir.mkdirs()
                    val targetFile = File(targetDir, safeName)
                    FileOutputStream(targetFile).use { it.write(bytes) }
                    if (isApk) {
                        val uri = FileProvider.getUriForFile(
                            appContext,
                            "${appContext.packageName}.fileprovider",
                            targetFile
                        )
                        mainHandler.post { launchApkInstaller(uri) }
                    }
                }
            } catch (_: Throwable) {
                // Ignore storage write errors
            }
        }
        return true
    }

    @JavascriptInterface
    fun getNetworkType(): String {
        if (!originAllowed) return "unknown"
        return try {
            val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                ?: return "unknown"
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val network = cm.activeNetwork ?: return "none"
                val caps = cm.getNetworkCapabilities(network) ?: return "none"
                when {
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "wifi"
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
                    else -> "unknown"
                }
            } else {
                @Suppress("DEPRECATION")
                val info = cm.activeNetworkInfo ?: return "none"
                @Suppress("DEPRECATION")
                if (!info.isConnected) return "none"
                @Suppress("DEPRECATION")
                when (info.type) {
                    ConnectivityManager.TYPE_WIFI, ConnectivityManager.TYPE_ETHERNET -> "wifi"
                    ConnectivityManager.TYPE_MOBILE, ConnectivityManager.TYPE_WIMAX -> "cellular"
                    else -> "unknown"
                }
            }
        } catch (_: Throwable) {
            "unknown"
        }
    }

    @JavascriptInterface
    fun setKeepScreenOn(enabled: Boolean) {
        if (!originAllowed) return
        mainHandler.post {
            if (enabled) {
                activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            } else {
                activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }
    }

    fun release() {
        trackedApkDownloads.clear()
        executor.shutdownNow()
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = appContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (manager.getNotificationChannel(UPDATES_CHANNEL_ID) == null) {
                val updatesChannel = NotificationChannel(
                    UPDATES_CHANNEL_ID,
                    "App Updates",
                    NotificationManager.IMPORTANCE_DEFAULT
                ).apply {
                    description = "Notifications when apps you follow have a new update."
                }
                manager.createNotificationChannel(updatesChannel)
            }
            if (manager.getNotificationChannel(NEW_APPS_CHANNEL_ID) == null) {
                val newAppsChannel = NotificationChannel(
                    NEW_APPS_CHANNEL_ID,
                    "New Apps",
                    NotificationManager.IMPORTANCE_DEFAULT
                ).apply {
                    description = "Notifications when a new app is uploaded or becomes available."
                }
                manager.createNotificationChannel(newAppsChannel)
            }
        }
    }

    private fun launchApkInstaller(apkUri: Uri) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                !packageManager.canRequestPackageInstalls()
            ) {
                val settingsIntent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${appContext.packageName}")
                ).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                appContext.startActivity(settingsIntent)
                return
            }
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(apkUri, APK_MIME_TYPE)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            appContext.startActivity(installIntent)
        } catch (_: Throwable) {
            // Silently ignore if no package installer is available
        }
    }

    private fun buildDetectionMap(packageNames: List<String>): JSONObject {
        val result = JSONObject()
        for (pkg in packageNames) {
            result.put(pkg, getPackageInfoSafe(pkg) != null)
        }
        return result
    }

    private fun getPackageInfoSafe(packageName: String): PackageInfo? {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                packageManager.getPackageInfo(
                    packageName,
                    PackageManager.PackageInfoFlags.of(0L)
                )
            } else {
                @Suppress("DEPRECATION")
                packageManager.getPackageInfo(packageName, 0)
            }
        } catch (_: PackageManager.NameNotFoundException) {
            null
        } catch (_: SecurityException) {
            null
        }
    }

    private fun getInstalledPackagesSafe(): List<PackageInfo> {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                packageManager.getInstalledPackages(PackageManager.PackageInfoFlags.of(0L))
            } else {
                @Suppress("DEPRECATION")
                packageManager.getInstalledPackages(0)
            }
        } catch (_: SecurityException) {
            emptyList()
        }
    }

    private fun parseRequestedPackages(rawJson: String): List<String> {
        if (rawJson.length > MAX_INPUT_LENGTH) return emptyList()
        return try {
            val array = JSONArray(rawJson)
            val result = ArrayList<String>(minOf(array.length(), MAX_BATCH_SIZE))
            val seen = HashSet<String>()
            val count = minOf(array.length(), MAX_BATCH_SIZE)
            for (i in 0 until count) {
                val rawPkg = array.optString(i, "").trim().lowercase()
                if (rawPkg.isEmpty()) continue
                if (!PACKAGE_NAME_REGEX.matches(rawPkg)) continue
                if (!isAllowedOrInstalledPackage(rawPkg)) continue
                if (seen.add(rawPkg)) result.add(rawPkg)
            }
            result
        } catch (_: JSONException) {
            emptyList()
        }
    }

    private fun sanitizeFileName(raw: String): String {
        val cleaned = raw
            .replace(Regex("[\\\\/:*?\"<>|\\x00-\\x1f]"), "_")
            .trim()
            .take(120)
        return cleaned.ifEmpty { "studio-store-download.bin" }
    }

    private fun isOriginAllowed(url: String?): Boolean {
        val origin = normalizeOrigin(url) ?: return false
        return origin in allowedOriginSet
    }

    private fun normalizeOrigin(url: String?): String? {
        if (url.isNullOrBlank()) return null
        val uri = try {
            Uri.parse(url)
        } catch (_: Throwable) {
            return null
        }
        val scheme = uri.scheme?.lowercase() ?: return null
        val host = uri.host?.lowercase() ?: return null
        if (scheme != "https" && host != "localhost" && host != "127.0.0.1") return null
        val port = uri.port
        val isDefaultPort = (scheme == "https" && port == 443) || (scheme == "http" && port == 80)
        return if (port == -1 || isDefaultPort) "$scheme://$host" else "$scheme://$host:$port"
    }

    companion object {
        const val JS_INTERFACE_PRIMARY = "StudioStoreNative"
        const val JS_INTERFACE_LEGACY = "BuildShelfNative"
        const val JS_EVENT_NAME = "buildshelf:installed-apps"
        const val JS_INSTALL_PROGRESS_EVENT = "studiostore:install-progress"
        const val JS_INSTALL_COMPLETE_EVENT = "studiostore:install-complete"
        const val JS_UNINSTALL_COMPLETE_EVENT = "studiostore:uninstall-complete"
        const val JS_GOOGLE_AUTH_RESULT_EVENT = "studiostore:google-auth-result"
        const val JS_BIOMETRIC_RESULT_EVENT = "studiostore:biometric-result"
        const val JS_FOLDER_PICKER_RESULT_EVENT = "studiostore:folder-picker-result"
        const val JS_SYSTEM_THEME_EVENT = "studiostore:system-theme-changed"
        const val JS_PERMISSIONS_UPDATED_EVENT = "studiostore:permissions-updated"
        const val UPDATES_CHANNEL_ID = "studio_store_updates"
        const val NEW_APPS_CHANNEL_ID = "studio_store_new_apps"
        private const val PREFS_INSTALLED_PKGS = "studio_store_installed_pkgs"
        private const val PREFS_TRACKED_DOWNLOADS = "studio_store_tracked_downloads"
        private const val NOTIFICATION_ACCENT_COLOR = 0xFFD91E18.toInt()
        const val REQ_POST_NOTIFICATIONS = 1042
        const val REQ_ALL_PERMISSIONS = 1043
        private const val APK_MIME_TYPE = "application/vnd.android.package-archive"
        private const val MAX_BATCH_SIZE = 200
        private const val MAX_INPUT_LENGTH = 32_000
        private const val MAX_BASE64_LENGTH = 34_000_000
        private val PACKAGE_NAME_REGEX = Regex("^[a-z][a-z0-9_]*(\\.[a-z0-9_]+)+$")
        private val PACKAGE_NAME_ANY_CASE_REGEX = Regex("^[a-zA-Z][a-zA-Z0-9_]*(\\.[a-zA-Z0-9_]+)+$")
    }
}
