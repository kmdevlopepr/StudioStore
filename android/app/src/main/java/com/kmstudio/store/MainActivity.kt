package com.kmstudio.store

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebSettings
import android.app.Activity
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.getcapacitor.BridgeActivity
import com.getcapacitor.WebViewListener
import android.app.Dialog
import android.graphics.Color
import android.os.Message
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.CookieManager
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import android.webkit.WebChromeClient
import android.webkit.WebViewClient
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.auth.api.signin.GoogleSignInStatusCodes
import com.google.android.gms.common.api.ApiException

class MainActivity : BridgeActivity() {

    private var storeBridge: StudioStoreBridge? = null
    private var downloadReceiverRegistered = false
    private var installReceiverRegistered = false
    private var packageRemovedReceiverRegistered = false
    private var activePopupDialog: Dialog? = null
    private var pendingFilePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingFolderRequestId: String? = null
    private var explicitSystemBarDark: Boolean? = null

    private fun isSystemNightMode(): Boolean {
        val nightFlags = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        return nightFlags == Configuration.UI_MODE_NIGHT_YES
    }

    @Suppress("DEPRECATION")
    private fun applySystemBarTheme(isDark: Boolean) {
        try {
            WindowCompat.setDecorFitsSystemWindows(window, true)
            window.clearFlags(
                WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION or
                    WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS
            )
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
            window.navigationBarColor = if (isDark) {
                Color.parseColor("#231F1E")
            } else {
                Color.parseColor("#F5EBEA")
            }
            window.statusBarColor = if (isDark) {
                Color.parseColor("#161211")
            } else {
                Color.parseColor("#FFF8F7")
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                window.navigationBarDividerColor = if (isDark) {
                    Color.parseColor("#393433")
                } else {
                    Color.parseColor("#D8C2BF")
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                window.isNavigationBarContrastEnforced = true
            }
            val controller = WindowInsetsControllerCompat(window, window.decorView)
            controller.isAppearanceLightNavigationBars = !isDark
            controller.isAppearanceLightStatusBars = !isDark
            window.decorView.setBackgroundColor(
                if (isDark) Color.parseColor("#161211") else Color.parseColor("#FFF8F7")
            )
        } catch (_: Throwable) {
            // Non-fatal on customized Android skins
        }
    }

    private val folderPickerLauncher = registerForActivityResult(
        ActivityResultContracts.OpenDocumentTree()
    ) { uri ->
        val reqId = pendingFolderRequestId
        pendingFolderRequestId = null
        if (reqId == null) return@registerForActivityResult
        if (uri == null) {
            storeBridge?.dispatchFolderPickerResult(reqId, null)
            return@registerForActivityResult
        }
        try {
            val takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            contentResolver.takePersistableUriPermission(uri, takeFlags)
        } catch (_: Throwable) {
            // Non-fatal if persistable flags unsupported
        }
        val friendly = resolveFriendlyFolderPath(uri)
        storeBridge?.dispatchFolderPickerResult(reqId, friendly)
    }

    private fun resolveFriendlyFolderPath(uri: Uri): String {
        val path = uri.path.orEmpty()
        val docId = try {
            android.provider.DocumentsContract.getTreeDocumentId(uri)
        } catch (_: Throwable) {
            ""
        }
        val raw = if (docId.isNotBlank()) docId else path
        val colonIdx = raw.indexOf(':')
        val relative = if (colonIdx >= 0) raw.substring(colonIdx + 1).trim() else raw.trim()
        val cleaned = relative.removePrefix("/").removeSuffix("/")
        return if (cleaned.isBlank() || cleaned.equals("primary", ignoreCase = true)) {
            "Downloads/StudioStore"
        } else if (!cleaned.startsWith("Download", ignoreCase = true)) {
            "Downloads/$cleaned"
        } else {
            cleaned
        }
    }

    private fun materializePickerUri(uri: Uri): Uri {
        if (uri.scheme?.lowercase() != "content") return uri
        return try {
            val mime = contentResolver.getType(uri).orEmpty().lowercase()
            val ext = when {
                mime.contains("png") -> ".png"
                mime.contains("webp") -> ".webp"
                mime.contains("gif") -> ".gif"
                mime.contains("heic") -> ".heic"
                mime.contains("heif") -> ".heif"
                mime.contains("avif") -> ".avif"
                mime.contains("bmp") -> ".bmp"
                mime.contains("jpeg") || mime.contains("jpg") -> ".jpg"
                mime.contains("android.package-archive") -> ".apk"
                mime.contains("zip") -> ".zip"
                else -> ""
            }
            val dir = java.io.File(cacheDir, "picker_uploads")
            if (!dir.exists()) dir.mkdirs()
            val cutoff = System.currentTimeMillis() - 60 * 60 * 1000L
            dir.listFiles()?.forEach { f ->
                if (f.lastModified() < cutoff) {
                    try { f.delete() } catch (_: Throwable) {}
                }
            }
            val target = java.io.File(dir, "pick_${System.currentTimeMillis()}_${java.util.UUID.randomUUID().toString().take(8)}$ext")
            val copied = contentResolver.openInputStream(uri)?.use { input ->
                target.outputStream().use { output ->
                    val buf = ByteArray(16 * 1024)
                    var total = 0L
                    while (true) {
                        val read = input.read(buf)
                        if (read == -1) break
                        output.write(buf, 0, read)
                        total += read
                    }
                    total
                }
            } ?: 0L
            if (copied > 0L && target.exists()) {
                androidx.core.content.FileProvider.getUriForFile(
                    this,
                    "${packageName}.fileprovider",
                    target
                )
            } else {
                try { target.delete() } catch (_: Throwable) {}
                uri
            }
        } catch (_: Throwable) {
            uri
        }
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = pendingFilePathCallback
        pendingFilePathCallback = null
        if (callback == null) return@registerForActivityResult
        if (result.resultCode != Activity.RESULT_OK || result.data == null) {
            callback.onReceiveValue(null)
            return@registerForActivityResult
        }
        try {
            val data = result.data
            val clipData = data?.clipData
            val rawUris = if (clipData != null && clipData.itemCount > 0) {
                Array(clipData.itemCount) { i -> clipData.getItemAt(i).uri }
            } else {
                WebChromeClient.FileChooserParams.parseResult(result.resultCode, data)
            }
            if (rawUris.isNullOrEmpty()) {
                callback.onReceiveValue(null)
                return@registerForActivityResult
            }
            // Copy content:// URIs (e.g., Google Photos cloud picker) into local FileProvider
            // cache off the main thread so WebView gets a reliable, seekable file handle.
            val urisCopy = rawUris.copyOf()
            Thread {
                val safeUris = Array(urisCopy.size) { i -> materializePickerUri(urisCopy[i]) }
                runOnUiThread {
                    try {
                        callback.onReceiveValue(safeUris)
                    } catch (_: Throwable) {
                        callback.onReceiveValue(null)
                    }
                }
            }.start()
        } catch (_: Throwable) {
            callback.onReceiveValue(null)
        }
    }

    private val googleSignInLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_CANCELED && result.data == null) {
            storeBridge?.dispatchGoogleAuthResult(
                idToken = null,
                email = null,
                displayName = null,
                photoUrl = null,
                error = "Google Sign-In was cancelled."
            )
            return@registerForActivityResult
        }
        try {
            val task = GoogleSignIn.getSignedInAccountFromIntent(result.data)
            val account = task.getResult(ApiException::class.java)
            val idToken = account.idToken
            if (idToken.isNullOrBlank()) {
                storeBridge?.dispatchGoogleAuthResult(
                    idToken = null,
                    email = account.email,
                    displayName = account.displayName,
                    photoUrl = account.photoUrl?.toString(),
                    error = "Google Sign-In could not complete. Please try again or use email sign-in."
                )
            } else {
                storeBridge?.dispatchGoogleAuthResult(
                    idToken = idToken,
                    email = account.email,
                    displayName = account.displayName,
                    photoUrl = account.photoUrl?.toString(),
                    error = null
                )
            }
        } catch (e: ApiException) {
            val friendly = when (e.statusCode) {
                GoogleSignInStatusCodes.SIGN_IN_CANCELLED ->
                    "Google Sign-In was cancelled."
                GoogleSignInStatusCodes.DEVELOPER_ERROR ->
                    "Google Sign-In is unavailable on this app build right now. Please sign in with email below."
                GoogleSignInStatusCodes.NETWORK_ERROR ->
                    "Network error during Google Sign-In. Check your connection and try again."
                else ->
                    "Google Sign-In failed. Please try again or sign in with email below."
            }
            storeBridge?.dispatchGoogleAuthResult(
                idToken = null,
                email = null,
                displayName = null,
                photoUrl = null,
                error = friendly,
                code = e.statusCode
            )
        } catch (t: Throwable) {
            storeBridge?.dispatchGoogleAuthResult(
                idToken = null,
                email = null,
                displayName = null,
                photoUrl = null,
                error = t.message?.take(140) ?: "Google Sign-In failed."
            )
        }
    }

    private fun launchGoogleSignIn(webClientId: String) {
        val cleanClientId = webClientId.trim()
        if (cleanClientId.isEmpty()) {
            storeBridge?.dispatchGoogleAuthResult(
                idToken = null,
                email = null,
                displayName = null,
                photoUrl = null,
                error = "Missing Google OAuth web client ID."
            )
            return
        }
        try {
            val gso = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestIdToken(cleanClientId)
                .requestEmail()
                .build()
            val client = GoogleSignIn.getClient(this, gso)
            // Clear any cached account selection for this app (without revoking access or
            // removing accounts from the phone) so Play Services always shows the native
            // one-tap account picker with all Google accounts on the device.
            client.signOut().addOnCompleteListener {
                try {
                    googleSignInLauncher.launch(client.signInIntent)
                } catch (t: Throwable) {
                    storeBridge?.dispatchGoogleAuthResult(
                        idToken = null,
                        email = null,
                        displayName = null,
                        photoUrl = null,
                        error = t.message?.take(140) ?: "Could not open Google account picker."
                    )
                }
            }
        } catch (t: Throwable) {
            storeBridge?.dispatchGoogleAuthResult(
                idToken = null,
                email = null,
                displayName = null,
                photoUrl = null,
                error = t.message?.take(140) ?: "Could not start Google Sign-In."
            )
        }
    }

    private fun signOutGoogle(webClientId: String) {
        try {
            val cleanClientId = webClientId.trim()
            val gsoBuilder = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestEmail()
            if (cleanClientId.isNotEmpty()) {
                gsoBuilder.requestIdToken(cleanClientId)
            }
            val client = GoogleSignIn.getClient(this, gsoBuilder.build())
            client.signOut()
        } catch (_: Throwable) {
            // Non-fatal
        }
    }

    private fun getBiometricAuthenticators(): Int {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            BiometricManager.Authenticators.BIOMETRIC_STRONG or
                BiometricManager.Authenticators.BIOMETRIC_WEAK or
                BiometricManager.Authenticators.DEVICE_CREDENTIAL
        } else {
            BiometricManager.Authenticators.BIOMETRIC_WEAK
        }
    }

    private fun canUseDeviceBiometric(): Boolean {
        return try {
            val manager = BiometricManager.from(this)
            manager.canAuthenticate(getBiometricAuthenticators()) == BiometricManager.BIOMETRIC_SUCCESS
        } catch (_: Throwable) {
            false
        }
    }

    private fun launchBiometricPrompt(requestId: String, title: String, subtitle: String) {
        try {
            val manager = BiometricManager.from(this)
            val authenticators = getBiometricAuthenticators()
            val status = manager.canAuthenticate(authenticators)
            if (status != BiometricManager.BIOMETRIC_SUCCESS) {
                val msg = when (status) {
                    BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED ->
                        "No fingerprint or screen lock is set up on this device."
                    BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE,
                    BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE ->
                        "Fingerprint sensor is unavailable on this device."
                    else ->
                        "Biometric verification is not available on this device."
                }
                storeBridge?.dispatchBiometricResult(
                    requestId = requestId,
                    success = false,
                    error = msg,
                    unavailable = true
                )
                return
            }

            val executor = ContextCompat.getMainExecutor(this)
            val prompt = BiometricPrompt(
                this,
                executor,
                object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                        super.onAuthenticationSucceeded(result)
                        storeBridge?.dispatchBiometricResult(
                            requestId = requestId,
                            success = true,
                            error = null,
                            unavailable = false
                        )
                    }

                    override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                        super.onAuthenticationError(errorCode, errString)
                        val cancelled = errorCode == BiometricPrompt.ERROR_USER_CANCELED ||
                            errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON ||
                            errorCode == BiometricPrompt.ERROR_CANCELED
                        storeBridge?.dispatchBiometricResult(
                            requestId = requestId,
                            success = false,
                            error = if (cancelled) "Fingerprint verification cancelled." else errString.toString(),
                            unavailable = false
                        )
                    }

                    override fun onAuthenticationFailed() {
                        super.onAuthenticationFailed()
                        // Prompt remains open for retry until user succeeds, cancels, or locks out
                    }
                }
            )

            val infoBuilder = BiometricPrompt.PromptInfo.Builder()
                .setTitle(title.ifBlank { "Confirm your fingerprint" })
                .setSubtitle(subtitle.ifBlank { "Verify your identity in KM Studio Store" })
                .setAllowedAuthenticators(authenticators)

            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
                infoBuilder.setNegativeButtonText("Cancel")
            }

            prompt.authenticate(infoBuilder.build())
        } catch (t: Throwable) {
            storeBridge?.dispatchBiometricResult(
                requestId = requestId,
                success = false,
                error = t.message?.take(140) ?: "Could not open fingerprint prompt.",
                unavailable = true
            )
        }
    }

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
            val appId = intent.getStringExtra(PackageInstallReceiver.EXTRA_APP_ID) ?: ""
            val pkg = intent.getStringExtra(PackageInstallReceiver.EXTRA_TARGET_PACKAGE) ?: ""
            val realPkg = intent.getStringExtra(PackageInstallReceiver.EXTRA_REAL_PACKAGE) ?: ""
            val success = intent.getBooleanExtra(PackageInstallReceiver.EXTRA_SUCCESS, false)
            val msg = intent.getStringExtra(PackageInstallReceiver.EXTRA_MESSAGE) ?: ""
            storeBridge?.dispatchInstallComplete(pkg, success, msg, appId, realPkg)
        }
    }

    private val packageRemovedReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != Intent.ACTION_PACKAGE_REMOVED) return
            // Ignore package replacement during an in-place app update
            if (intent.getBooleanExtra(Intent.EXTRA_REPLACING, false)) return
            val removedPkg = intent.data?.schemeSpecificPart ?: return
            storeBridge?.handlePackageRemoved(removedPkg)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        applySystemBarTheme(isSystemNightMode())

        val webView = bridge?.webView ?: return
        val baseUa = webView.settings.userAgentString
        val sanitizedUa = baseUa.replace("; wv", "").replace(Regex("Version/\\d+\\.\\d+\\s*"), "")

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowContentAccess = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportMultipleWindows(true)
            javaScriptCanOpenWindowsAutomatically = true
            userAgentString = sanitizedUa
        }

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)

        webView.webChromeClient = object : WebChromeClient() {
            override fun onCreateWindow(
                view: WebView?,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message?
            ): Boolean {
                if (resultMsg == null) return false
                val popupWebView = WebView(this@MainActivity).apply {
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    settings.databaseEnabled = true
                    settings.allowContentAccess = true
                    settings.userAgentString = sanitizedUa
                    settings.setSupportMultipleWindows(true)
                    settings.javaScriptCanOpenWindowsAutomatically = true
                    layoutParams = ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                }
                val cookieMgr = CookieManager.getInstance()
                cookieMgr.setAcceptCookie(true)
                cookieMgr.setAcceptThirdPartyCookies(popupWebView, true)

                val popupDialog = Dialog(this@MainActivity, android.R.style.Theme_DeviceDefault_NoActionBar_Fullscreen).apply {
                    setContentView(popupWebView)
                    setOnDismissListener {
                        try {
                            cookieMgr.flush()
                        } catch (_: Throwable) {}
                        if (activePopupDialog === this) {
                            activePopupDialog = null
                        }
                        try {
                            popupWebView.destroy()
                        } catch (_: Throwable) {}
                    }
                }
                activePopupDialog = popupDialog

                popupWebView.webChromeClient = object : WebChromeClient() {
                    override fun onCloseWindow(window: WebView?) {
                        try {
                            cookieMgr.flush()
                            popupDialog.dismiss()
                        } catch (_: Throwable) {}
                    }
                }

                popupWebView.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
                        return false
                    }

                    override fun onPageFinished(view: WebView?, url: String?) {
                        super.onPageFinished(view, url)
                        try {
                            cookieMgr.flush()
                        } catch (_: Throwable) {}
                    }
                }

                val transport = resultMsg.obj as? WebView.WebViewTransport
                if (transport != null) {
                    transport.webView = popupWebView
                    resultMsg.sendToTarget()
                    popupDialog.show()
                    return true
                }
                return false
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                // Always clear any previously unresolved callback so WebView never hangs.
                pendingFilePathCallback?.onReceiveValue(null)
                pendingFilePathCallback = null
                if (filePathCallback == null) return false

                pendingFilePathCallback = filePathCallback
                val allowMultiple =
                    fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE

                val requestedTypes = fileChooserParams?.acceptTypes
                    ?.map { it.trim().lowercase() }
                    ?.filter { it.isNotEmpty() }
                    ?: emptyList()

                // Android Intent.setType crashes/returns empty for extensions like ".apk".
                val resolvedMime = when {
                    requestedTypes.isEmpty() -> "*/*"
                    requestedTypes.any { it == "*/*" || it.startsWith(".") } -> "*/*"
                    requestedTypes.size == 1 && requestedTypes[0].contains("/") -> requestedTypes[0]
                    requestedTypes.all { it.startsWith("image/") } -> "image/*"
                    else -> "*/*"
                }

                val contentIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = resolvedMime
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultiple)
                }

                val chooserTitle = when {
                    resolvedMime == "image/*" -> "Select image"
                    else -> "Select file"
                }

                return try {
                    fileChooserLauncher.launch(Intent.createChooser(contentIntent, chooserTitle))
                    true
                } catch (_: ActivityNotFoundException) {
                    try {
                        val fallbackIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
                            addCategory(Intent.CATEGORY_OPENABLE)
                            type = "*/*"
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultiple)
                        }
                        fileChooserLauncher.launch(Intent.createChooser(fallbackIntent, "Select file"))
                        true
                    } catch (_: Throwable) {
                        pendingFilePathCallback?.onReceiveValue(null)
                        pendingFilePathCallback = null
                        false
                    }
                } catch (_: Throwable) {
                    pendingFilePathCallback?.onReceiveValue(null)
                    pendingFilePathCallback = null
                    false
                }
            }
        }

        val nativeBridge = StudioStoreBridge(
            activity = this,
            webView = webView,
            allowedPackages = TARGET_PACKAGES,
            allowedOrigins = ALLOWED_ORIGINS,
            onLaunchGoogleSignIn = { webClientId ->
                launchGoogleSignIn(webClientId)
            },
            onSignOutGoogle = { webClientId ->
                signOutGoogle(webClientId)
            },
            onCheckBiometricAvailable = {
                canUseDeviceBiometric()
            },
            onLaunchBiometric = { requestId, title, subtitle ->
                launchBiometricPrompt(requestId, title, subtitle)
            },
            onLaunchFolderPicker = { requestId ->
                pendingFolderRequestId = requestId
                try {
                    folderPickerLauncher.launch(null)
                } catch (_: Throwable) {
                    storeBridge?.dispatchFolderPickerResult(requestId, null)
                }
            },
            onSetSystemBarTheme = { isDark ->
                explicitSystemBarDark = isDark
                applySystemBarTheme(isDark)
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

        ContextCompat.registerReceiver(
            this,
            packageRemovedReceiver,
            IntentFilter(Intent.ACTION_PACKAGE_REMOVED).apply {
                addDataScheme("package")
            },
            ContextCompat.RECEIVER_EXPORTED,
        )
        packageRemovedReceiverRegistered = true

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val dialog = activePopupDialog
                if (dialog != null && dialog.isShowing) {
                    dialog.dismiss()
                    activePopupDialog = null
                    return
                }
                val wv = bridge?.webView
                if (wv == null) {
                    moveTaskToBack(true)
                    return
                }
                wv.evaluateJavascript(
                    "(function(){try{return window.__studioStoreHandleBack?window.__studioStoreHandleBack():'exit';}catch(e){return 'exit';}})();"
                ) { result ->
                    val cleaned = result?.trim()?.trim('"') ?: "exit"
                    if (cleaned == "handled") {
                        return@evaluateJavascript
                    }
                    if (wv.canGoBack()) {
                        wv.goBack()
                    } else {
                        moveTaskToBack(true)
                    }
                }
            }
        })
    }

    override fun onResume() {
        super.onResume()
        applySystemBarTheme(explicitSystemBarDark ?: isSystemNightMode())
        storeBridge?.dispatchSystemThemeChanged()
        storeBridge?.dispatchPermissionsUpdated()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        if (explicitSystemBarDark == null) {
            val isDark = (newConfig.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
            applySystemBarTheme(isDark)
        }
        storeBridge?.dispatchSystemThemeChanged()
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray,
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == StudioStoreBridge.REQ_POST_NOTIFICATIONS ||
            requestCode == StudioStoreBridge.REQ_ALL_PERMISSIONS
        ) {
            storeBridge?.dispatchPermissionsUpdated()
        }
    }

    override fun onPause() {
        super.onPause()
        bridge?.webView?.resumeTimers()
    }

    override fun onDestroy() {
        try {
            pendingFilePathCallback?.onReceiveValue(null)
            pendingFilePathCallback = null
            activePopupDialog?.dismiss()
            activePopupDialog = null
        } catch (_: Throwable) {}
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
        if (packageRemovedReceiverRegistered) {
            try {
                unregisterReceiver(packageRemovedReceiver)
            } catch (_: Throwable) {
                // Ignore
            }
            packageRemovedReceiverRegistered = false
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
