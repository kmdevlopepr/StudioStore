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
        val packageName = intent.getStringExtra(EXTRA_TARGET_PACKAGE)
            ?: intent.getStringExtra(PackageInstaller.EXTRA_PACKAGE_NAME)
            ?: ""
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
                    broadcastResult(context, packageName, false, "Unable to open installer prompt.")
                }
            }
            return
        }

        val success = status == PackageInstaller.STATUS_SUCCESS
        val readable = if (success) {
            "Installed successfully."
        } else {
            message.ifBlank { "Installation failed (code $status)." }
        }
        broadcastResult(context, packageName, success, readable)
    }

    private fun broadcastResult(
        context: Context,
        packageName: String,
        success: Boolean,
        message: String,
    ) {
        val resultIntent = Intent(ACTION_INSTALL_RESULT).apply {
            setPackage(context.packageName)
            putExtra(EXTRA_TARGET_PACKAGE, packageName)
            putExtra(EXTRA_SUCCESS, success)
            putExtra(EXTRA_MESSAGE, message)
        }
        context.sendBroadcast(resultIntent)
    }

    companion object {
        const val ACTION_INSTALL_RESULT = "com.kmstudio.store.INSTALL_RESULT"
        const val EXTRA_TARGET_PACKAGE = "target_package"
        const val EXTRA_SUCCESS = "success"
        const val EXTRA_MESSAGE = "message"
    }
}
