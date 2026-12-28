package com.kmstudio.store

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Bundle
import android.webkit.URLUtil
import android.webkit.WebSettings
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.core.content.ContextCompat
import com.getcapacitor.BridgeActivity
import com.getcapacitor.WebViewListener

class MainActivity : BridgeActivity() {

    private var storeBridge: StudioStoreBridge? = null
    private var downloadReceiverRegistered = false

    private val downloadCompleteReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
            val downloadId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
            if (downloadId != -1L) {
                storeBridge?.handleDownloadComplete(downloadId)
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val webView = bridge?.webView ?: return
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowContentAccess = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportMultipleWindows(false)
        }

        val nativeBridge = StudioStoreBridge(
            activity = this,
            webView = webView,
            allowedPackages = TARGET_PACKAGES,
            allowedOrigins = ALLOWED_ORIGINS,
        )
        storeBridge = nativeBridge

        webView.addJavascriptInterface(nativeBridge, StudioStoreBridge.JS_INTERFACE_PRIMARY)
        webView.addJavascriptInterface(nativeBridge, StudioStoreBridge.JS_INTERFACE_LEGACY)
        nativeBridge.updateCurrentUrl(webView.url ?: "https://localhost")

        bridge?.addWebViewListener(object : WebViewListener() {
            override fun onPageStarted(view: WebView) {
                nativeBridge.updateCurrentUrl(view.url)
            }

            override fun onPageLoaded(view: WebView) {
                nativeBridge.updateCurrentUrl(view.url)
            }

            override fun onPageCommitVisible(view: WebView, url: String) {
                nativeBridge.updateCurrentUrl(url)
            }
        })

        webView.setDownloadListener { url, _, contentDisposition, mimeType, _ ->
            val guessedName = URLUtil.guessFileName(url, contentDisposition, mimeType)
            nativeBridge.enqueueDownload(url, guessedName, guessedName, mimeType)
        }

        val filter = IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE)
        ContextCompat.registerReceiver(
            this,
            downloadCompleteReceiver,
            filter,
            ContextCompat.RECEIVER_EXPORTED,
        )
        downloadReceiverRegistered = true

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val wv = bridge?.webView
                if (wv != null && wv.canGoBack()) {
                    wv.goBack()
                } else {
                    moveTaskToBack(true)
                }
            }
        })
    }

    override fun onPause() {
        super.onPause()
        // Keep JS timers running while backgrounded so active transfers finish cleanly.
        bridge?.webView?.resumeTimers()
    }

    override fun onDestroy() {
        if (downloadReceiverRegistered) {
            try {
                unregisterReceiver(downloadCompleteReceiver)
            } catch (_: Throwable) {
                // Ignore if already unregistered
            }
            downloadReceiverRegistered = false
        }
        bridge?.webView?.let { wv ->
            wv.removeJavascriptInterface(StudioStoreBridge.JS_INTERFACE_PRIMARY)
            wv.removeJavascriptInterface(StudioStoreBridge.JS_INTERFACE_LEGACY)
        }
        storeBridge?.release()
        storeBridge = null
        super.onDestroy()
    }

    companion object {
        private val ALLOWED_ORIGINS = setOf(
            "https://localhost",
            "https://ais-pre-xxlwquuwrvf7yhsr6qnh6v-734966080533.europe-west2.run.app",
            "https://ais-dev-xxlwquuwrvf7yhsr6qnh6v-734966080533.europe-west2.run.app",
        )

        // Must match <queries> declarations in AndroidManifest.xml (no QUERY_ALL_PACKAGES).
        private val TARGET_PACKAGES = setOf(
            "com.studiostore.folionotes",
            "com.studiostore.gitdeck",
            "com.studiostore.alpineapex",
            "com.studiostore.bastiongrid",
            "com.studiostore.swatchdial",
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
            "com.kmstudio.store",
        )
    }
}
