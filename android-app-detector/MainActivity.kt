package com.buildshelf.wrapper

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity

/**
 * Minimal WebView host wiring ONLY InstalledAppsBridge for app detection.
 * Keep TARGET_PACKAGES in sync with <queries> in AndroidManifest.xml.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var installedAppsBridge: InstalledAppsBridge

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this)
        setContentView(webView)

        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true

        installedAppsBridge = InstalledAppsBridge(
            context = this,
            webView = webView,
            allowedPackages = TARGET_PACKAGES,
            allowedOrigins = setOf(STORE_ORIGIN),
        )
        webView.addJavascriptInterface(
            installedAppsBridge,
            InstalledAppsBridge.JS_INTERFACE_NAME,
        )

        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                installedAppsBridge.updateCurrentUrl(url)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                installedAppsBridge.updateCurrentUrl(url)
            }

            override fun doUpdateVisitedHistory(view: WebView?, url: String?, isReload: Boolean) {
                installedAppsBridge.updateCurrentUrl(url)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?,
            ): Boolean {
                // Keep navigation inside the trusted store origin
                val target = request?.url ?: return true
                return "${target.scheme}://${target.host}".lowercase() != STORE_ORIGIN.lowercase()
            }
        }

        webView.loadUrl(STORE_URL)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            // Move BuildShelf to the background instead of closing so downloads and state persist.
            moveTaskToBack(true)
        }
    }

    override fun onPause() {
        // Keep JS timers alive while backgrounded so active downloads/syncing aren't frozen.
        super.onPause()
        webView.resumeTimers()
    }

    override fun onDestroy() {
        webView.removeJavascriptInterface(InstalledAppsBridge.JS_INTERFACE_NAME)
        installedAppsBridge.release()
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val STORE_ORIGIN = "https://ais-pre-xxlwquuwrvf7yhsr6qnh6v-734966080533.europe-west2.run.app"
        private const val STORE_URL = "$STORE_ORIGIN/"

        // Must match <queries> declarations in AndroidManifest.xml (no QUERY_ALL_PACKAGES).
        private val TARGET_PACKAGES = setOf(
            "com.buildshelf.folionotes",
            "com.buildshelf.gitdeck",
            "com.buildshelf.alpineapex",
            "com.buildshelf.bastiongrid",
            "com.buildshelf.swatchdial",
            "com.buildshelf.breezechat",
            "com.buildshelf.paperdrop",
            "com.buildshelf.keylock",
            "com.buildshelf.waveplayer",
            "com.buildshelf.clipstream",
            "com.buildshelf.pocketterm",
            "com.buildshelf.netguard",
            "com.buildshelf.shelfsync",
            "com.buildshelf.pulsearena",
            "com.buildshelf.voltcircuit",
        )
    }
}
