package dev.lesfric.app

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import dev.lesfric.feature.identity.data.SessionState
import dev.lesfric.feature.reflect.day.Reminder
import dev.lesfric.feature.reflect.day.dueNow
import dev.lesfric.feature.reflect.day.nextCheck
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.json.JSONArray
import org.json.JSONObject
import java.time.ZoneId

/**
 * Reminds about plans and calendar blocks, each once. It looks again when the next one is due and
 * at least every half hour, so that what was changed elsewhere is picked up.
 */
object ReminderCenter {
    private const val CHANNEL = "plans"
    private const val EVERY = 30 * 60_000L
    private val one = Mutex()

    private fun prefs(context: Context) = context.getSharedPreferences("reminders", Context.MODE_PRIVATE)

    /** The account's time zone, kept for when this runs with no screen open. */
    fun zone(context: Context, timezone: String) = prefs(context).edit().putString("zone", timezone).apply()

    /** Sends what is due and sets the next look. True if there is anything to remind about. */
    suspend fun check(context: Context): Boolean = one.withLock {
        val app = context.applicationContext as LesfricApp
        val alarms = context.getSystemService(AlarmManager::class.java)
        val again = PendingIntent.getBroadcast(
            context, 0, Intent(context, ReminderReceiver::class.java), PendingIntent.FLAG_IMMUTABLE,
        )
        if (app.container.auth.state.value == SessionState.SignedOut) {
            alarms.cancel(again)
            prefs(context).edit().remove("list").remove("sent").apply()
            return@withLock false
        }
        val prefs = prefs(context)
        val timezone = prefs.getString("zone", null) ?: ZoneId.systemDefault().id
        // Offline, what was last read still goes off on time.
        val list = try {
            app.container.day.reminders(timezone).also { prefs.edit().putString("list", write(it)).apply() }
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            read(prefs.getString("list", null))
        }
        val now = System.currentTimeMillis()
        val sent = prefs.getStringSet("sent", emptySet()).orEmpty()
        val due = dueNow(list, sent, now)
        due.forEach { send(context, it) }
        val keys = list.map { it.key }.toSet()
        prefs.edit().putStringSet("sent", sent.intersect(keys) + due.map { it.key }).apply()

        val at = nextCheck(list, now, EVERY)
        if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, again)
        } else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, again)
        list.isNotEmpty()
    }

    fun refresh(context: Context) {
        CoroutineScope(Dispatchers.IO).launch { runCatching { check(context) } }
    }

    private fun send(context: Context, reminder: Reminder) {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        manager.createNotificationChannel(NotificationChannel(CHANNEL, "Plans and calendar", NotificationManager.IMPORTANCE_HIGH))
        val id = reminder.key.hashCode()
        val open = PendingIntent.getActivity(
            context, 0, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE,
        )
        val builder = Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(reminder.title)
            .setContentText(reminder.text)
            .setContentIntent(open)
            .setAutoCancel(true)
        reminder.taskId?.let { task ->
            val start = Intent(context, ReminderReceiver::class.java).setAction(START).putExtra("task", task).putExtra("id", id)
            val pending = PendingIntent.getBroadcast(context, id, start, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            builder.addAction(Notification.Action.Builder(null, "Start", pending).build())
        }
        manager.notify(id, builder.build())
    }

    private fun write(list: List<Reminder>) = JSONArray(
        list.map {
            JSONObject().put("key", it.key).put("at", it.at).put("title", it.title).put("text", it.text).put("task", it.taskId ?: "")
        },
    ).toString()

    private fun read(text: String?): List<Reminder> = runCatching {
        val list = JSONArray(text ?: "[]")
        (0 until list.length()).map { list.getJSONObject(it) }.map {
            Reminder(it.getString("key"), it.getLong("at"), it.getString("title"), it.getString("text"), it.getString("task").ifEmpty { null })
        }
    }.getOrDefault(emptyList())

    const val START = "dev.lesfric.app.START_PLANNED"
}

/** The alarm, a restart of the phone, and the Start button on a reminder. */
class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext as? LesfricApp ?: return
        val result = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                withTimeout(9_000) {
                    if (intent.action == ReminderCenter.START) start(app, intent) else ReminderCenter.check(app)
                }
            } catch (_: Exception) {
                // The next alarm tries again.
            } finally {
                result.finish()
            }
        }
    }

    private suspend fun start(app: LesfricApp, intent: Intent) {
        val task = intent.getStringExtra("task") ?: return
        val manager = app.getSystemService(NotificationManager::class.java)
        try {
            app.container.chronicle.startTimer(buildJsonObject { put("taskId", task) })
            manager.cancel(intent.getIntExtra("id", 0))
            TimerNotification.sync(app, app.container.chronicle.timer.value)
            Widgets.refresh(app)
        } catch (e: Exception) {
            TimerNotification.failed(app, e.message ?: "Open lesfric and start it there.", "Couldn’t start the timer from here")
        }
    }
}
