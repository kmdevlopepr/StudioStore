package com.buildshelf.wrapper

import android.content.Context
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Focused @JavascriptInterface bridge that ONLY scans and detects whether
 * allowlisted target packages (matching <queries> in AndroidManifest.xml) are
 * installed on the device.
 *
 * Returns a JSON map of `{ "packageName": boolean }` so the web store can
 * toggle buttons between "Install" and "Open".
 */
class InstalledAppsBridge(
    context: Context,
    private val webView: WebView,
    allowedPackages: Set<String>,
    allowedOrigins: Set<String>,
) {
    private val appContext: Context = context.applicationContext
    private val packageManager: PackageManager = appContext.packageManager
    private val mainHandler = Handler(Looper.getMainLooper())
    private val executor: ExecutorService = Executors.newSingleThreadExecutor()

    private val allowedPackageSet: Set<String> = allowedPackages
        .map { it.trim().lowercase() }
        .filter { PACKAGE_NAME_REGEX.matches(it) }
        .toSet()

    private val allowedOriginSet: Set<String> = allowedOrigins
        .mapNotNull { normalizeOrigin(it) }
        .toSet()

    @Volatile
    private var originAllowed: Boolean = false

    /**
     * Call from WebViewClient.onPageStarted / onPageFinished / doUpdateVisitedHistory
     * so synchronous bridge calls know whether the active document is on a trusted origin.
     */
    fun updateCurrentUrl(url: String?) {
        originAllowed = isOriginAllowed(url)
    }

    /**
     * Synchronous check for a JSON array of package names, e.g.:
     *   window.BuildShelfNative.checkInstalledPackages(JSON.stringify(["com.buildshelf.folionotes"]))
     *
     * Returns a JSON object map:
     *   {"com.buildshelf.folionotes":true}
     */
    @JavascriptInterface
    fun checkInstalledPackages(packageNamesJson: String): String {
        if (!originAllowed) return "{}"
        val requested = parseRequestedPackages(packageNamesJson)
        if (requested.isEmpty()) return "{}"
        return buildDetectionMap(requested).toString()
    }

    /**
     * Non-blocking scan that runs PackageManager checks on a background thread
     * and pushes the resulting `{ "packageName": boolean }` JSON map back to the
     * web UI via a `buildshelf:installed-apps` CustomEvent.
     */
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

    /**
     * Returns all allowlisted packages currently installed as a JSON map
     * `{ "packageName": true/false }`, using getInstalledPackages() safely across API levels.
     * On Android 11+ (API 30+), Android restricts results to packages declared in <queries>.
     */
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

    /** Release the background executor when the hosting Activity is destroyed. */
    fun release() {
        executor.shutdownNow()
    }

    private fun buildDetectionMap(packageNames: List<String>): JSONObject {
        val result = JSONObject()
        for (pkg in packageNames) {
            result.put(pkg, isPackageInstalledSafe(pkg))
        }
        return result
    }

    /**
     * Checks a single package using PackageManager.getPackageInfo() safely across API levels.
     * API 33+ (TIRAMISU) uses PackageInfoFlags; older APIs use the int overload.
     */
    private fun isPackageInstalledSafe(packageName: String): Boolean {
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
            true
        } catch (_: PackageManager.NameNotFoundException) {
            false
        } catch (_: SecurityException) {
            false
        }
    }

    /**
     * Calls PackageManager.getInstalledPackages() safely across API levels.
     * Because QUERY_ALL_PACKAGES is NOT declared, Android 11+ automatically scopes
     * the returned list to this app and packages explicitly listed in <queries>.
     */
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

    private fun isOriginAllowed(url: String?): Boolean {
        val origin = normalizeOrigin(url) ?: return false
        return origin in allowedOriginSet
    }

    private fun normalizeOrigin(url: String?): String? {
        if (url.isNullOrBlank()) return null
        val uri = Uri.parse(url)
        val scheme = uri.scheme?.lowercase() ?: return null
        val host = uri.host?.lowercase() ?: return null
        if (scheme != "https" && host != "localhost" && host != "127.0.0.1") return null
        val port = uri.port
        val isDefaultPort = (scheme == "https" && port == 443) || (scheme == "http" && port == 80)
        return if (port == -1 || isDefaultPort) "$scheme://$host" else "$scheme://$host:$port"
    }

    companion object {
        const val JS_INTERFACE_NAME = "BuildShelfNative"
        const val JS_EVENT_NAME = "buildshelf:installed-apps"
        private const val MAX_BATCH_SIZE = 200
        private const val MAX_INPUT_LENGTH = 32_000
        private val PACKAGE_NAME_REGEX = Regex("^[a-z][a-z0-9_]*(\\.[a-z0-9_]+)+$")
    }
}
