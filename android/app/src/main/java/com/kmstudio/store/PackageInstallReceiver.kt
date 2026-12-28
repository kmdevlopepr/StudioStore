package com.kmstudio.store

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build

/**
 * Receives commit results from Android PackageInstaller sessions started by KM Studio Store.
 * Handles STATUS_PENDING_USER_ACTION by launching the system confirmation sheet directly,
 * and relays final success/failure status back to MainActivity for live UI updates.
 */
class PackageInstallReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        val appId = intent.getStringExtra(EXTRA_APP_ID) ?: ""
        val realPackageName = intent.getStringExtra(PackageInstaller.EXTRA_PACKAGE_NAME)
            ?: intent.getStringExtra(EXTRA_REAL_PACKAGE)
            ?: ""
        val packageName = intent.getStringExtra(EXTRA_TARGET_PACKAGE)
            ?.ifBlank { realPackageName }
            ?: realPackageName
        val message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: ""

        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            val confirmIntent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra(Intent.EXTRA_INTENT)
            }
            if (confirmIntent != null) {
                confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                try {
                    context.startActivity(confirmIntent)
                } catch (_: Throwable) {
                    broadcastResult(
                        context,
                        appId,
                        packageName,
                        realPackageName,
                        false,
                        "Unable to open Android installer prompt. Check 'Install unknown apps' permission."
                    )
                }
            } else {
                broadcastResult(
                    context,
                    appId,
                    packageName,
                    realPackageName,
                    false,
                    "Android did not provide an installation prompt."
                )
            }
            return
        }

        val success = status == PackageInstaller.STATUS_SUCCESS
        val readable = if (success) {
            "Installed successfully."
        } else {
            val fallback = when (status) {
                PackageInstaller.STATUS_FAILURE_ABORTED ->
                    "Installation was cancelled."
                PackageInstaller.STATUS_FAILURE_BLOCKED ->
                    "Installation was blocked by Android security or Play Protect."
                PackageInstaller.STATUS_FAILURE_CONFLICT ->
                    "Conflicts with an existing app (different signature). Uninstall the old version first."
                PackageInstaller.STATUS_FAILURE_INCOMPATIBLE ->
                    "This APK is not compatible with your Android version or CPU."
                PackageInstaller.STATUS_FAILURE_INVALID ->
                    "The downloaded file is not a valid Android APK."
                PackageInstaller.STATUS_FAILURE_STORAGE ->
                    "Not enough free storage space to install this app."
                else ->
                    "Installation failed (code $status)."
            }
            if (message.isNotBlank() && !message.startsWith("INSTALL_FAILED_")) message else fallback
        }
        broadcastResult(context, appId, packageName, realPackageName, success, readable)
    }

    private fun broadcastResult(
        context: Context,
        appId: String,
        packageName: String,
        realPackageName: String,
        success: Boolean,
        message: String,
    ) {
        val resultIntent = Intent(ACTION_INSTALL_RESULT).apply {
            setPackage(context.packageName)
            putExtra(EXTRA_APP_ID, appId)
            putExtra(EXTRA_TARGET_PACKAGE, packageName)
            putExtra(EXTRA_REAL_PACKAGE, realPackageName)
            putExtra(EXTRA_SUCCESS, success)
            putExtra(EXTRA_MESSAGE, message)
        }
        context.sendBroadcast(resultIntent)
    }

    companion object {
        const val ACTION_INSTALL_RESULT = "com.kmstudio.store.INSTALL_RESULT"
        const val EXTRA_APP_ID = "app_id"
        const val EXTRA_TARGET_PACKAGE = "target_package"
        const val EXTRA_REAL_PACKAGE = "real_package"
        const val EXTRA_SUCCESS = "success"
        const val EXTRA_MESSAGE = "message"
    }
}
