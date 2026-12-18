package tech.devdaj.ledger.capture

import android.content.ComponentName
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class NotificationCaptureModule : Module() {
  private val context
    get() = requireNotNull(appContext.reactContext) { "React context is not available." }

  override fun definition() = ModuleDefinition {
    Name("NotificationCapture")

    Function("isAccessGranted") {
      val enabled = Settings.Secure.getString(
        context.contentResolver,
        "enabled_notification_listeners"
      ) ?: ""
      // Exact component match: a substring check would accept any package sharing our prefix.
      enabled.split(":").any { ComponentName.unflattenFromString(it)?.packageName == context.packageName }
    }

    Function("openAccessSettings") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
    }

    Function("getAllowlist") {
      CaptureStore.getAllowlist(context).toList()
    }

    Function("setAllowlist") { packages: List<String> ->
      CaptureStore.setAllowlist(context, packages)
    }

    Function("drainCaptured") {
      CaptureStore.drain(context)
    }
  }
}
