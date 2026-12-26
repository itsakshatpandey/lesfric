package dev.lesfric.feature.collect

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageEvents.Event
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Build
import android.os.Process
import org.json.JSONObject

/** Copies Android's own usage history into the log, carrying on from where it last stopped. */
object UsageReader {
    private const val POSITION = "usage_position"
    private const val FIRST_READ_MS = 24 * 60 * 60_000L

    /** Android can write an event a moment late, so the newest seconds wait for the next read. */
    private const val SETTLE_MS = 3_000L

    private val names = mapOf(
        Event.ACTIVITY_RESUMED to "open",
        Event.ACTIVITY_PAUSED to "pause",
        Event.ACTIVITY_STOPPED to "stop",
        Event.SCREEN_INTERACTIVE to "screen_on",
        Event.SCREEN_NON_INTERACTIVE to "screen_off",
        Event.KEYGUARD_SHOWN to "locked",
        Event.KEYGUARD_HIDDEN to "unlocked",
        Event.FOREGROUND_SERVICE_START to "service_start",
        Event.FOREGROUND_SERVICE_STOP to "service_stop",
        Event.DEVICE_SHUTDOWN to "shutdown",
        Event.DEVICE_STARTUP to "startup",
    )

    /** The app most recently opened, as far as the history has been read. */
    @Volatile
    var lastOpened: String? = null
        private set

    // Tracking needs Android 12: below it, access is as good as not given.
    fun allowed(context: Context): Boolean =
        Build.VERSION.SDK_INT >= 31 && context.getSystemService(AppOpsManager::class.java).unsafeCheckOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName,
        ) == AppOpsManager.MODE_ALLOWED

    @Synchronized
    fun sync(context: Context) {
        if (!allowed(context)) return
        val prefs = context.getSharedPreferences("collect", Context.MODE_PRIVATE)
        val to = System.currentTimeMillis() - SETTLE_MS
        val from = prefs.getLong(POSITION, to - FIRST_READ_MS)
        if (to <= from) return
        // Null while the device is still locked after a restart: try again on the next read.
        val history: UsageEvents =
            context.getSystemService(UsageStatsManager::class.java).queryEvents(from, to) ?: return
        val rows = mutableListOf<JSONObject>()
        val event = Event()
        val incognito = Incognito.periods(context)
        while (history.getNextEvent(event)) {
            val name = names[event.eventType] ?: continue
            val pkg = event.packageName
            if (hidden(pkg, event.timeStamp, incognito)) continue
            if (name == "open") lastOpened = pkg
            rows += LogStore.event(event.timeStamp, name) {
                if (pkg != "android") put("app", pkg)
                event.className?.let { put("screen", it) }
            }
        }
        LogStore.append(context, rows)
        prefs.edit().putLong(POSITION, to).commit()
    }
}
