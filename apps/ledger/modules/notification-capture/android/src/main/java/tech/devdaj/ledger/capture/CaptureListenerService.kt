package tech.devdaj.ledger.capture

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject

class CaptureListenerService : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification) {
    val allowlist = CaptureStore.getAllowlist(this)
    if (!allowlist.contains(sbn.packageName)) return

    if (sbn.isOngoing) return
    val flags = sbn.notification?.flags ?: 0
    if ((flags and Notification.FLAG_GROUP_SUMMARY) != 0) return

    val extras = sbn.notification?.extras
    val title = extras?.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
    val bigText = extras?.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString() ?: ""
    val text = if (bigText.isNotBlank()) bigText else (extras?.getCharSequence(Notification.EXTRA_TEXT)?.toString() ?: "")

    if (PasscodeFilter.isPasscode("$title $text")) return

    val capture = JSONObject().apply {
      put("packageName", sbn.packageName)
      put("title", title)
      put("text", text)
      put("postedAt", sbn.postTime)
      put("key", sbn.key ?: "")
    }
    CaptureStore.append(this, capture)
  }
}
