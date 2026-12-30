package dev.lesfric.feature.collect

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast

/**
 * Payment apps refuse to run while an accessibility service is on. This switches the browser one
 * off, opens GPay, and switches it on again once GPay has been left.
 */
object Pay {
    private const val GPAY = "com.google.android.apps.nbu.paisa.user"
    private const val PREFS = "pay"
    private const val SINCE = "since"
    private const val SEEN = "seen"
    private const val AWAY = "away"
    /** How long GPay has to appear before the service is switched back on regardless. */
    private const val OPENING_MS = 60_000L
    /** Looks in a row without GPay in front before it counts as left. */
    private const val LEFT_AFTER = 3

    /** Parts of the phone that come up over GPay without it having been left. */
    private val over = listOf("permissioncontroller", "systemui", "com.google.android.gms", "inputmethod")

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun paused(context: Context) = prefs(context).contains(SINCE)

    /** Only possible once the permission has been given from a computer. */
    fun allowed(context: Context) =
        context.checkSelfPermission(Manifest.permission.WRITE_SECURE_SETTINGS) == PackageManager.PERMISSION_GRANTED

    private fun service(context: Context) = ComponentName(context, BrowserService::class.java)

    private fun enabled(context: Context) =
        Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
            .orEmpty().split(':').filter { it.isNotEmpty() }

    private fun write(context: Context, services: List<String>) {
        Settings.Secure.putString(
            context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES, services.joinToString(":"),
        )
    }

    /** Switches the service off, if it is on. */
    private fun pause(context: Context) {
        val all = enabled(context)
        val others = all.filter { ComponentName.unflattenFromString(it) != service(context) }
        if (others.size == all.size) return
        // Noted first: whatever happens next, it gets switched back on.
        prefs(context).edit().clear().putLong(SINCE, System.currentTimeMillis()).commit()
        write(context, others)
        BrowserService.sites.clear()
    }

    fun resume(context: Context) {
        if (!paused(context) || !allowed(context)) return
        val all = enabled(context)
        if (all.none { ComponentName.unflattenFromString(it) == service(context) }) {
            write(context, all + service(context).flattenToString())
            Settings.Secure.putInt(context.contentResolver, Settings.Secure.ACCESSIBILITY_ENABLED, 1)
        }
        prefs(context).edit().clear().commit()
    }

    /** One look at whether GPay has been left, switching the service back on if so. */
    fun watch(context: Context) {
        if (!paused(context)) return
        val prefs = prefs(context)
        val front = front(context, prefs.getLong(SINCE, 0))
        if (front == GPAY) {
            prefs.edit().putBoolean(SEEN, true).putInt(AWAY, 0).apply()
            return
        }
        if (!prefs.getBoolean(SEEN, false)) {
            if (System.currentTimeMillis() - prefs.getLong(SINCE, 0) > OPENING_MS) resume(context)
            return
        }
        // Nothing new in front since it was last seen, or only something laid over it.
        if (front == null || over.any { it in front }) return
        val away = prefs.getInt(AWAY, 0) + 1
        if (away >= LEFT_AFTER) resume(context) else prefs.edit().putInt(AWAY, away).apply()
    }

    /** The app last brought to the front since [since]. */
    @SuppressLint("InlinedApi")
    private fun front(context: Context, since: Long): String? {
        val events = context.getSystemService(UsageStatsManager::class.java)
            .queryEvents(since, System.currentTimeMillis())
        val event = UsageEvents.Event()
        var front: String? = null
        while (events.getNextEvent(event)) {
            if (event.eventType == UsageEvents.Event.ACTIVITY_RESUMED) front = event.packageName
        }
        return front
    }

    private fun open(context: Context) {
        val gpay = context.packageManager.getLaunchIntentForPackage(GPAY)
        if (gpay == null) Toast.makeText(context, "GPay isn’t installed", Toast.LENGTH_LONG).show()
        else context.startActivity(gpay)
    }

    internal fun start(activity: Activity) {
        // Without usage access nothing would notice GPay being left.
        val able = Build.VERSION.SDK_INT >= 31 && allowed(activity) && UsageReader.allowed(activity)
        if (able) {
            pause(activity)
            TrackerService.start(activity, TrackerService.PAY)
            open(activity)
            activity.finish()
            return
        }
        AlertDialog.Builder(activity, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle("One step left")
            .setMessage(
                if (!UsageReader.allowed(activity)) "Give lesfric usage access first, under Collect, Setup."
                else "Connect the phone to your computer and run:\n\n" +
                    "adb shell pm grant ${activity.packageName} android.permission.WRITE_SECURE_SETTINGS",
            )
            .setPositiveButton("Open GPay anyway") { _, _ -> open(activity) }
            .setNegativeButton("Close", null)
            .setOnDismissListener { activity.finish() }
            .show()
    }
}

/** The second icon on the phone, named GPay to stand in for it. */
class PayActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Pay.start(this)
    }
}
