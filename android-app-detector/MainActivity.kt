package com.buildshelf.wrapper

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity

/**
 * Minimal WebView host wiring InstalledAppsBridge and safe WebChromeClient file uploads.
 * Keep TARGET_PACKAGES in sync with <queries> in AndroidManifest.xml.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var installedAppsBridge: InstalledAppsBridge
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        if (callback == null) return@registerForActivityResult
        val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        callback.onReceiveValue(uris)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this)
        setContentView(webView)

        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = true
        webView.settings.allowContentAccess = true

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

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                params: FileChooserParams?,
            ): Boolean {
                // Cancel any prior unresolved callback so WebView inputs never freeze
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback

                val accept = params?.acceptTypes?.firstOrNull { it.contains("/") } ?: "*/*"
                val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = if (accept.isBlank()) "*/*" else accept
                    if (params?.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                }
                return try {
                    fileChooserLauncher.launch(Intent.createChooser(intent, "Choose file"))
                    true
                } catch (_: Throwable) {
                    filePathCallback?.onReceiveValue(null)
                    filePathCallback = null
                    false
                }
            }
        }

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
            // Move Studio Store to the background instead of closing so downloads and state persist.
            moveTaskToBack(true)
        }
    }

    override fun onPause() {
        // Keep JS timers alive while backgrounded so active downloads/syncing aren't frozen.
        super.onPause()
        webView.resumeTimers()
    }

    override fun onDestroy() {
        filePathCallback?.onReceiveValue(null)
        filePathCallback = null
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
