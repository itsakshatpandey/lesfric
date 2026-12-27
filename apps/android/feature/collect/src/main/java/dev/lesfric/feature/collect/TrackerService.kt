package dev.lesfric.feature.collect

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.PowerManager
import android.util.Log

/** Reads the usage history once a minute while the screen is on, and notices calls. */
// Only ever started by `start`, which checks for Android 12.
@SuppressLint("NewApi")
class TrackerService : Service() {
    private lateinit var thread: HandlerThread
    private lateinit var handler: Handler
    private lateinit var audio: AudioManager
    private var inCall = false
    private var polls = 0
    private var live: Live? = null
    private var lives: List<Live> = emptyList()
    private val drift = Drift()

    private val poll = object : Runnable {
        override fun run() {
            read()
            if (getSystemService(PowerManager::class.java).isInteractive) {
                handler.postDelayed(this, POLL_MS)
            }
        }
    }

    private val screen = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            handler.removeCallbacks(poll)
            // Time with the screen off is not time spent drifting.
            handler.post { drift.reset() }
            handler.postDelayed(poll, AFTER_SCREEN_MS)
        }
    }

    /** Any call, in WhatsApp or on the phone network, puts the audio system in a call mode. */
    private val mode = AudioManager.OnModeChangedListener { onMode(it) }

    override fun onCreate() {
        super.onCreate()
        thread = HandlerThread("collect").apply { start() }
        handler = Handler(thread.looper)
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL, "Live tracking", NotificationManager.IMPORTANCE_LOW),
        )
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(NUDGE, "Drift nudge", NotificationManager.IMPORTANCE_HIGH),
        )
        startForeground(NOTIFICATION, notification("Tracking"))
        LogStore.add(this, "tracker_start")
        registerReceiver(
            screen,
            IntentFilter().apply {
                addAction(Intent.ACTION_SCREEN_ON)
                addAction(Intent.ACTION_SCREEN_OFF)
            },
        )
        audio = getSystemService(AudioManager::class.java)
        audio.addOnModeChangedListener({ handler.post(it) }, mode)
        handler.post { onMode(audio.mode) }
        handler.post(poll)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val quiet = when (intent?.action) {
            BACK -> 2L
            LATER -> 5L
            BREAK -> 30L
            else -> null
        }
        if (quiet != null) {
            handler.post { drift.quiet(System.currentTimeMillis(), quiet * 60_000) }
            getSystemService(NotificationManager::class.java).cancel(NUDGE_ID)
        }
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        unregisterReceiver(screen)
        audio.removeOnModeChangedListener(mode)
        thread.quitSafely()
        LogStore.add(this, "tracker_stop")
        super.onDestroy()
    }

    private fun onMode(mode: Int) {
        val kind = when (mode) {
            AudioManager.MODE_IN_CALL -> "phone"
            AudioManager.MODE_IN_COMMUNICATION -> "app"
            else -> null
        }
        if ((kind != null) == inCall) return
        inCall = kind != null
        // Android doesn't name the calling app. The nearby `open` and `service_start` rows do.
        LogStore.add(this, if (inCall) "call_start" else "call_end") { put("kind", kind) }
    }

    private fun read() {
        try {
            UsageReader.sync(this)
        } catch (e: Exception) {
            Log.e("Collect", "Reading the usage history failed", e)
        }
        // Every few minutes, and as the screen goes off, so the other devices' timer is current.
        val interactive = getSystemService(PowerManager::class.java).isInteractive
        if (polls++ % UPLOAD_EVERY == 0 || !interactive) {
            if (Collect.upload(this)) {
                val mine = Collect.deviceId(this)
                lives = Collect.day()?.lives.orEmpty()
                live = lives.firstOrNull { it.deviceId == mine }
            }
        }
        val app = UsageReader.lastOpened
        val site = app?.let { BrowserService.sites[it] }
        val running = live
        if (interactive && app != null) nudge(app, site)
        val text = when {
            !UsageReader.allowed(this) -> "Needs usage access: tap to fix"
            running != null -> {
                val lost = running.distractedSeconds
                val away = if (lost >= 60) " · ${length(lost)} distracted" else ""
                "${running.label} · ${running.focus}% focus$away"
            }
            app == null -> "Tracking"
            else -> listOfNotNull(labelOf(this, app), site).joinToString(" · ")
        }
        getSystemService(NotificationManager::class.java).notify(NOTIFICATION, notification(text, running?.since))
    }

    private fun nudge(app: String, site: String?) {
        val manager = getSystemService(NotificationManager::class.java)
        val label = labelOf(this, app)
        val distracted = app != packageName && distracting(app, site, label, live?.by.orEmpty())
        if (!distracted) manager.cancel(NUDGE_ID)
        if (!drift.tick(distracted, System.currentTimeMillis())) return
        val task = Collect.workingOn(lives) ?: return
        fun action(name: String, text: String) = Notification.Action.Builder(
            null, text,
            PendingIntent.getService(this, name.hashCode(), Intent(this, TrackerService::class.java).setAction(name), PendingIntent.FLAG_IMMUTABLE),
        ).build()
        manager.notify(
            NUDGE_ID,
            Notification.Builder(this, NUDGE)
                .setSmallIcon(R.drawable.ic_collect)
                .setContentTitle("Back to $task?")
                .setContentText("You’ve been on ${site ?: label} for a few minutes.")
                .setAutoCancel(true)
                .addAction(action(BACK, "Back"))
                .addAction(action(LATER, "5 more minutes"))
                .addAction(action(BREAK, "On a break"))
                .build(),
        )
    }

    private fun notification(text: String, since: Long? = null): Notification =
        Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_collect)
            .setContentTitle("Collect")
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            // With a stretch running, the notification counts its time up by itself.
            .setShowWhen(since != null)
            .setUsesChronometer(since != null)
            .setWhen(since ?: System.currentTimeMillis())
            .setContentIntent(
                PendingIntent.getActivity(
                    this, 0, packageManager.getLaunchIntentForPackage(packageName), PendingIntent.FLAG_IMMUTABLE,
                ),
            )
            .build()

    companion object {
        private const val CHANNEL = "live"
        private const val NOTIFICATION = 1
        private const val NUDGE = "nudge"
        private const val NUDGE_ID = 2001
        private const val BACK = "nudge.back"
        private const val LATER = "nudge.later"
        private const val BREAK = "nudge.break"
        private const val POLL_MS = 60_000L
        private const val UPLOAD_EVERY = 3
        private const val AFTER_SCREEN_MS = 4_000L

        /** Android refuses this from the background in some states; the next chance tries again. */
        fun start(context: Context) {
            // Only once tracking has been switched on, by granting usage access.
            if (Build.VERSION.SDK_INT < 31 || !UsageReader.allowed(context)) return
            try {
                context.startForegroundService(Intent(context, TrackerService::class.java))
            } catch (e: IllegalStateException) {
                Log.w("Collect", "The tracker could not start now", e)
            }
        }

        fun labelOf(context: Context, pkg: String): String = runCatching {
            val pm = context.packageManager
            pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
        }.getOrDefault(pkg)
    }
}
