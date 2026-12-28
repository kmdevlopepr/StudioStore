package com.kmstudio.store

import android.app.Activity
import android.app.DownloadManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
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
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Focused @JavascriptInterface bridge connecting KM Studio Store's web UI
 * to native Android capabilities:
 *  - Scoped installed package detection & version checks (<queries>, no QUERY_ALL_PACKAGES)
 *  - Direct app launching via getLaunchIntentForPackage()
 *  - Native DownloadManager downloads with FileProvider APK install handoff
 *  - Saving exported files (.sqlite, .sql, manifests) to the device Downloads folder
 *  - Optional screen wake-lock during active downloads
 */
class StudioStoreBridge(
    private val activity: Activity,
    private val webView: WebView,
    allowedPackages: Set<String>,
    allowedOrigins: Set<String>,
) {
    private val appContext: Context = activity.applicationContext
    private val packageManager: PackageManager = appContext.packageManager
    private val mainHandler = Handler(Looper.getMainLooper())
    private val executor: ExecutorService = Executors.newSingleThreadExecutor()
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

    fun updateCurrentUrl(url: String?) {
        if (url.isNullOrBlank()) return
        originAllowed = isOriginAllowed(url)
    }

    @JavascriptInterface
    fun getAppVersion(): String {
        return try {
            getPackageInfoSafe(appContext.packageName)?.versionName ?: "3.0.0"
        } catch (_: Throwable) {
            "3.0.0"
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

    @JavascriptInterface
    fun getInstalledVersion(packageName: String): String {
        if (!originAllowed) return ""
        val pkg = packageName.trim().lowercase()
        if (!PACKAGE_NAME_REGEX.matches(pkg) || pkg !in allowedPackageSet) return ""
        return getPackageInfoSafe(pkg)?.versionName?.trim().orEmpty()
    }

    @JavascriptInterface
    fun openApp(packageName: String): Boolean {
        if (!originAllowed) return false
        val pkg = packageName.trim().lowercase()
        if (!PACKAGE_NAME_REGEX.matches(pkg) || pkg !in allowedPackageSet) return false
        return try {
            val launchIntent = packageManager.getLaunchIntentForPackage(pkg) ?: return false
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            appContext.startActivity(launchIntent)
            true
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun downloadFile(url: String, fileName: String, title: String): Boolean {
        if (!originAllowed) return false
        return enqueueDownload(url, fileName, title, null)
    }

    fun enqueueDownload(
        url: String,
        suggestedFileName: String?,
        title: String?,
        mimeType: String?,
    ): Boolean {
        val trimmed = url.trim()
        val uri = try {
            Uri.parse(trimmed)
        } catch (_: Throwable) {
            return false
        }
        val scheme = uri.scheme?.lowercase() ?: return false
        if (scheme != "https") return false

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

        return try {
            val dm = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            val request = DownloadManager.Request(uri).apply {
                setTitle(title?.ifBlank { finalName } ?: finalName)
                setDescription("Downloading from KM Studio Store")
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setAllowedOverMetered(true)
                setAllowedOverRoaming(true)
                if (!mimeType.isNullOrBlank()) {
                    setMimeType(mimeType)
                } else if (isApk) {
                    setMimeType(APK_MIME_TYPE)
                }
                setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, finalName)
            }
            val downloadId = dm.enqueue(request)
            if (isApk) {
                trackedApkDownloads[downloadId] = finalName
            }
            true
        } catch (_: Throwable) {
            false
        }
    }

    fun handleDownloadComplete(downloadId: Long) {
        val fileName = trackedApkDownloads.remove(downloadId) ?: return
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
                    fileName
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
            // Ignore failed install handoffs; the APK remains in Downloads.
        }
    }

    @JavascriptInterface
    fun saveBase64File(base64Data: String, fileName: String, mimeType: String): Boolean {
        if (!originAllowed) return false
        if (base64Data.isBlank() || base64Data.length > MAX_BASE64_LENGTH) return false
        val safeName = sanitizeFileName(fileName.ifBlank { "studio-store-export.bin" })
        val resolvedMime = mimeType.ifBlank {
            if (safeName.endsWith(".apk", ignoreCase = true)) APK_MIME_TYPE
            else "application/octet-stream"
        }

        executor.execute {
            try {
                val clean = base64Data.substringAfter("base64,", base64Data)
                val bytes = Base64.decode(clean, Base64.DEFAULT)
                val isApk = safeName.endsWith(".apk", ignoreCase = true) ||
                    resolvedMime.equals(APK_MIME_TYPE, ignoreCase = true)

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                        put(MediaStore.Downloads.MIME_TYPE, resolvedMime)
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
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
                    val targetDir = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
                        ?: appContext.cacheDir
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
                if (rawPkg !in allowedPackageSet) continue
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
        private const val APK_MIME_TYPE = "application/vnd.android.package-archive"
        private const val MAX_BATCH_SIZE = 200
        private const val MAX_INPUT_LENGTH = 32_000
        private const val MAX_BASE64_LENGTH = 34_000_000
        private val PACKAGE_NAME_REGEX = Regex("^[a-z][a-z0-9_]*(\\.[a-z0-9_]+)+$")
    }
}
