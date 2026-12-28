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
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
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
import java.security.MessageDigest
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
 *  - Native SwipeRefreshLayout completion callback
 *  - Saving exported files (.sqlite, .sql, manifests) to the device Downloads folder
 *  - Optional screen wake-lock during active downloads
 */
class StudioStoreBridge(
    private val activity: Activity,
    private val webView: WebView,
    allowedPackages: Set<String>,
    allowedOrigins: Set<String>,
    private val onSetRefreshing: (Boolean) -> Unit,
    private val onLaunchGoogleSignIn: (String) -> Unit = {},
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
    }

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
    fun hasNativeRefresh(): Boolean = true

    @JavascriptInterface
    fun setRefreshing(refreshing: Boolean) {
        mainHandler.post { onSetRefreshing(refreshing) }
    }

    @JavascriptInterface
    fun signInWithGoogle(webClientId: String) {
        if (!originAllowed) return
        val cleanId = webClientId.trim()
        mainHandler.post { onLaunchGoogleSignIn(cleanId) }
    }

    @JavascriptInterface
    fun getSigningSha1(): String {
        return readSigningSha1()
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

    fun readSigningSha1(): String {
        return try {
            val certBytes: ByteArray? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val info = packageManager.getPackageInfo(
                    appContext.packageName,
                    PackageManager.GET_SIGNING_CERTIFICATES
                )
                val signingInfo = info.signingInfo
                val sig = if (signingInfo != null && signingInfo.hasMultipleSigners()) {
                    signingInfo.apkContentsSigners?.firstOrNull()
                } else {
                    signingInfo?.signingCertificateHistory?.firstOrNull()
                }
                sig?.toByteArray()
            } else {
                @Suppress("DEPRECATION")
                val info = packageManager.getPackageInfo(
                    appContext.packageName,
                    PackageManager.GET_SIGNATURES
                )
                @Suppress("DEPRECATION")
                info.signatures?.firstOrNull()?.toByteArray()
            }
            if (certBytes == null) return ""
            val digest = MessageDigest.getInstance("SHA-1").digest(certBytes)
            digest.joinToString(":") { "%02X".format(it) }
        } catch (_: Throwable) {
            ""
        }
    }

    fun dispatchGoogleAuthResult(
        idToken: String?,
        email: String?,
        displayName: String?,
        photoUrl: String?,
        error: String?,
        sha1: String? = null,
        code: Int? = null,
    ) {
        val payload = JSONObject().apply {
            if (!idToken.isNullOrBlank()) put("idToken", idToken)
            if (!email.isNullOrBlank()) put("email", email)
            if (!displayName.isNullOrBlank()) put("displayName", displayName)
            if (!photoUrl.isNullOrBlank()) put("photoUrl", photoUrl)
            if (!error.isNullOrBlank()) put("error", error)
            if (!sha1.isNullOrBlank()) put("sha1", sha1)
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
            val notification = NotificationCompat.Builder(appContext, UPDATES_CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title.ifBlank { "App update available" })
                .setContentText(body.ifBlank { "Tap to update in KM Studio Store." })
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .build()
            NotificationManagerCompat.from(appContext).notify(appId.hashCode(), notification)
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

    /**
     * Streams an HTTPS APK directly into Android's PackageInstaller.Session so updates
     * work Play-Store-style without asking users to find and tap downloaded APK files.
     * On Android 12+ (API 31+) sets USER_ACTION_NOT_REQUIRED; on Android 14+ (API 34+)
     * requests update ownership so subsequent updates from KM Studio Store install silently.
     */
    @JavascriptInterface
    fun installOrUpdateApk(url: String, packageName: String, appTitle: String): Boolean {
        if (!originAllowed) return false
        val trimmed = url.trim()
        if (!trimmed.startsWith("https://", ignoreCase = true)) return false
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
                    appContext.startActivity(settingsIntent)
                } catch (_: Throwable) {
                    // Ignore
                }
            }
            dispatchInstallComplete(
                cleanPkg,
                false,
                "Allow KM Studio Store to install apps, then tap Update again."
            )
            return true
        }

        executor.execute {
            streamApkIntoPackageInstaller(trimmed, if (hasValidPkg) cleanPkg else "", appTitle)
        }
        return true
    }

    private fun streamApkIntoPackageInstaller(
        apkUrl: String,
        targetPkg: String,
        appTitle: String,
    ) {
        var session: PackageInstaller.Session? = null
        var connection: HttpURLConnection? = null
        try {
            dispatchInstallProgress(targetPkg, 0, "downloading")
            connection = openHttpsConnectionWithRedirects(apkUrl, 5)
            val totalBytes = connection.contentLengthLong
            if (connection.responseCode !in 200..299) {
                throw IllegalStateException("Server returned HTTP ${connection.responseCode}")
            }

            val installer = packageManager.packageInstaller
            val params = PackageInstaller.SessionParams(
                PackageInstaller.SessionParams.MODE_FULL_INSTALL
            ).apply {
                if (targetPkg.isNotEmpty()) {
                    setAppPackageName(targetPkg)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    setRequestUpdateOwnership(true)
                }
                if (totalBytes > 0L) {
                    setSize(totalBytes)
                }
            }

            val sessionId = installer.createSession(params)
            session = installer.openSession(sessionId)

            connection.inputStream.use { input ->
                session.openWrite(
                    if (targetPkg.isNotEmpty()) "$targetPkg.apk" else "package.apk",
                    0L,
                    if (totalBytes > 0L) totalBytes else -1L
                ).use { out ->
                    val buffer = ByteArray(64 * 1024)
                    var copied = 0L
                    var lastEmit = 0L
                    while (true) {
                        val read = input.read(buffer)
                        if (read == -1) break
                        out.write(buffer, 0, read)
                        copied += read
                        val now = System.currentTimeMillis()
                        if (now - lastEmit >= 160L || (totalBytes > 0 && copied >= totalBytes)) {
                            lastEmit = now
                            val pct = if (totalBytes > 0L) {
                                ((copied * 98L) / totalBytes).toInt().coerceIn(0, 98)
                            } else {
                                50
                            }
                            session.setStagingProgress(pct / 100f)
                            dispatchInstallProgress(targetPkg, pct, "downloading")
                        }
                    }
                    session.fsync(out)
                }
            }

            dispatchInstallProgress(targetPkg, 99, "installing")
            val receiverIntent = Intent(appContext, PackageInstallReceiver::class.java).apply {
                putExtra(PackageInstallReceiver.EXTRA_TARGET_PACKAGE, targetPkg)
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
                t.message?.take(120) ?: "Failed to update ${appTitle.ifBlank { "app" }}."
            )
        } finally {
            connection?.disconnect()
        }
    }

    private fun openHttpsConnectionWithRedirects(startUrl: String, maxRedirects: Int): HttpURLConnection {
        var current = startUrl
        var redirects = 0
        while (true) {
            val uri = Uri.parse(current)
            if (uri.scheme?.lowercase() != "https") {
                throw SecurityException("Only HTTPS APK downloads are allowed.")
            }
            val conn = (URL(current).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 15_000
                readTimeout = 30_000
                requestMethod = "GET"
            }
            val code = conn.responseCode
            if (code in listOf(301, 302, 303, 307, 308)) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank() || redirects >= maxRedirects) {
                    throw IllegalStateException("Too many redirects while downloading APK.")
                }
                current = URL(URL(current), location).toString()
                redirects++
                continue
            }
            return conn
        }
    }

    fun dispatchInstallProgress(packageName: String, progress: Int, phase: String) {
        val payload = JSONObject().apply {
            put("packageName", packageName)
            put("progress", progress)
            put("phase", phase)
        }.toString()
        mainHandler.post {
            if (!isOriginAllowed(webView.url)) return@post
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('$JS_INSTALL_PROGRESS_EVENT', { detail: $payload }));",
                null
            )
        }
    }

    fun dispatchInstallComplete(packageName: String, success: Boolean, message: String) {
        val payload = JSONObject().apply {
            put("packageName", packageName)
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
            // Keep APK in Downloads on handoff error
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

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = appContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val existing = manager.getNotificationChannel(UPDATES_CHANNEL_ID)
            if (existing == null) {
                val channel = NotificationChannel(
                    UPDATES_CHANNEL_ID,
                    "App Updates",
                    NotificationManager.IMPORTANCE_DEFAULT
                ).apply {
                    description = "Notifications when apps you follow have a new update."
                }
                manager.createNotificationChannel(channel)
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
        const val JS_INSTALL_PROGRESS_EVENT = "studiostore:install-progress"
        const val JS_INSTALL_COMPLETE_EVENT = "studiostore:install-complete"
        const val JS_GOOGLE_AUTH_RESULT_EVENT = "studiostore:google-auth-result"
        const val UPDATES_CHANNEL_ID = "studio_store_updates"
        const val REQ_POST_NOTIFICATIONS = 1042
        private const val APK_MIME_TYPE = "application/vnd.android.package-archive"
        private const val MAX_BATCH_SIZE = 200
        private const val MAX_INPUT_LENGTH = 32_000
        private const val MAX_BASE64_LENGTH = 34_000_000
        private val PACKAGE_NAME_REGEX = Regex("^[a-z][a-z0-9_]*(\\.[a-z0-9_]+)+$")
    }
}
