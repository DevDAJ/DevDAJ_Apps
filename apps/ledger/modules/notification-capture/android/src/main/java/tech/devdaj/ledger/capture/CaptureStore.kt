package tech.devdaj.ledger.capture

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

object CaptureStore {
  private const val PREFS = "ledger_capture"
  private const val KEY_ALLOWLIST = "allowlist"
  private const val KEY_QUEUE = "queue"
  private const val MAX_ENTRIES = 200

  private fun prefs(context: Context) =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun getAllowlist(context: Context): Set<String> {
    val stored = prefs(context).getStringSet(KEY_ALLOWLIST, null)
    return stored?.toSet() ?: emptySet()
  }

  fun setAllowlist(context: Context, packages: List<String>) {
    prefs(context).edit().putStringSet(KEY_ALLOWLIST, packages.toSet()).apply()
  }

  @Synchronized
  fun append(context: Context, capture: JSONObject) {
    val arr = readQueue(context)
    arr.put(capture)
    // Drop oldest so we keep at most MAX_ENTRIES.
    while (arr.length() > MAX_ENTRIES) {
      arr.remove(0)
    }
    prefs(context).edit().putString(KEY_QUEUE, arr.toString()).apply()
  }

  @Synchronized
  fun drain(context: Context): List<Map<String, Any?>> {
    val arr = readQueue(context)
    val result = ArrayList<Map<String, Any?>>(arr.length())
    for (i in 0 until arr.length()) {
      val obj = arr.optJSONObject(i) ?: continue
      result.add(
        mapOf(
          "packageName" to obj.optString("packageName", ""),
          "title" to obj.optString("title", ""),
          "text" to obj.optString("text", ""),
          "postedAt" to obj.optLong("postedAt", 0L).toDouble(),
          "key" to obj.optString("key", ""),
        )
      )
    }
    prefs(context).edit().putString(KEY_QUEUE, "[]").apply()
    return result
  }

  private fun readQueue(context: Context): JSONArray {
    val raw = prefs(context).getString(KEY_QUEUE, null) ?: return JSONArray()
    return try {
      JSONArray(raw)
    } catch (_: Throwable) {
      JSONArray()
    }
  }
}
