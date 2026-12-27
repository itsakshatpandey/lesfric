package dev.lesfric.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import dev.lesfric.feature.reflect.chronicle.data.Entry
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import java.time.Instant

/** The ongoing notification shown while a timer runs. Android draws the ticking clock itself. */
object TimerNotification {
    private const val CHANNEL = "timer"
    private const val ID = 1

    fun sync(context: Context, entry: Entry?) {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        if (entry == null) {
            manager.cancel(ID)
            return
        }
        val stop = PendingIntent.getBroadcast(
            context, 0, Intent(context, TimerStopReceiver::class.java), PendingIntent.FLAG_IMMUTABLE,
        )
        manager.notify(
            ID,
            builder(context, manager)
                .setContentTitle(entry.title ?: entry.task?.name ?: "Timer running")
                .setContentText(entry.task?.goalName?.ifEmpty { null })
                .setWhen(Instant.parse(entry.start).toEpochMilli())
                .setShowWhen(true)
                .setUsesChronometer(true)
                .setOngoing(true)
                .addAction(Notification.Action.Builder(null, "Stop", stop).build())
                .build(),
        )
    }

    fun failed(context: Context, message: String, title: String = "Couldn’t stop the timer from here") {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        manager.notify(
            ID,
            builder(context, manager)
                .setContentTitle(title)
                .setContentText(message)
                .setStyle(Notification.BigTextStyle().bigText(message))
                .setAutoCancel(true)
                .build(),
        )
    }

    private fun builder(context: Context, manager: NotificationManager): Notification.Builder {
        manager.createNotificationChannel(NotificationChannel(CHANNEL, "Running timer", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(
            context, 0, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE,
        )
        return Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentIntent(open)
            .setOnlyAlertOnce(true)
    }
}

/** Handles the Stop button on the notification, with or without the app open. */
class TimerStopReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext as? LesfricApp ?: return
        val result = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                withTimeout(9_000) { app.container.chronicle.stopTimer() }
                TimerNotification.sync(app, null)
                // A plan may follow this timer.
                ReminderCenter.refresh(app)
                Widgets.refresh(app)
            } catch (e: Exception) {
                TimerNotification.failed(app, e.message ?: "Open lesfric and stop it there.")
            } finally {
                result.finish()
            }
        }
    }
}
