package com.kmstudio.store

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.ViewGroup
import android.webkit.URLUtil
import android.webkit.WebSettings
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import com.getcapacitor.BridgeActivity
import com.getcapacitor.WebViewListener

class MainActivity : BridgeActivity() {

    private var storeBridge: StudioStoreBridge? = null
    private var swipeRefreshLayout: SwipeRefreshLayout? = null
    private var downloadReceiverRegistered = false
    private var installReceiverRegistered = false
    private val refreshHandler = Handler(Looper.getMainLooper())
    private val stopRefreshRunnable = Runnable { swipeRefreshLayout?.isRefreshing = false }

    private val downloadCompleteReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
            val downloadId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
            if (downloadId != -1L) {
                storeBridge?.handleDownloadComplete(downloadId)
            }
        }
    }

    private val installResultReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != PackageInstallReceiver.ACTION_INSTALL_RESULT) return
            val pkg = intent.getStringExtra(PackageInstallReceiver.EXTRA_TARGET_PACKAGE) ?: ""
            val success = intent.getBooleanExtra(PackageInstallReceiver.EXTRA_SUCCESS, false)
            val msg = intent.getStringExtra(PackageInstallReceiver.EXTRA_MESSAGE) ?: ""
            storeBridge?.dispatchInstallComplete(pkg, success, msg)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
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

        // Wrap Capacitor's WebView in a native Android SwipeRefreshLayout
        val parent = webView.parent as? ViewGroup
        if (parent != null) {
            val index = parent.indexOfChild(webView)
            val layoutParams = webView.layoutParams
            parent.removeView(webView)

            val swipe = SwipeRefreshLayout(this).apply {
                setColorSchemeColors(0xFFD91E18.toInt(), 0xFFB81D18.toInt())
                setProgressBackgroundColorSchemeColor(0xFF231F1E.toInt())
                setOnChildScrollUpCallback { _, _ -> webView.scrollY > 0 }
                setOnRefreshListener {
                    refreshHandler.removeCallbacks(stopRefreshRunnable)
                    // Safety fallback so spinner never gets stuck
                    refreshHandler.postDelayed(stopRefreshRunnable, 4500L)
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('studiostore:native-refresh'));",
                        null
                    )
                }
            }
            swipe.addView(
                webView,
                ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )
            parent.addView(swipe, index, layoutParams)
            swipeRefreshLayout = swipe
        }

        val nativeBridge = StudioStoreBridge(
            activity = this,
            webView = webView,
            allowedPackages = TARGET_PACKAGES,
            allowedOrigins = ALLOWED_ORIGINS,
            onSetRefreshing = { refreshing ->
                refreshHandler.removeCallbacks(stopRefreshRunnable)
                swipeRefreshLayout?.isRefreshing = refreshing
            },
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

        ContextCompat.registerReceiver(
            this,
            downloadCompleteReceiver,
            IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
            ContextCompat.RECEIVER_EXPORTED,
        )
        downloadReceiverRegistered = true

        ContextCompat.registerReceiver(
            this,
            installResultReceiver,
            IntentFilter(PackageInstallReceiver.ACTION_INSTALL_RESULT),
            ContextCompat.RECEIVER_NOT_EXPORTED,
        )
        installReceiverRegistered = true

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
        bridge?.webView?.resumeTimers()
    }

    override fun onDestroy() {
        refreshHandler.removeCallbacks(stopRefreshRunnable)
        if (downloadReceiverRegistered) {
            try {
                unregisterReceiver(downloadCompleteReceiver)
            } catch (_: Throwable) {
                // Ignore
            }
            downloadReceiverRegistered = false
        }
        if (installReceiverRegistered) {
            try {
                unregisterReceiver(installResultReceiver)
            } catch (_: Throwable) {
                // Ignore
            }
            installReceiverRegistered = false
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
