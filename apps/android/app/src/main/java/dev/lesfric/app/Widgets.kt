package dev.lesfric.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import dev.lesfric.core.network.Dates
import dev.lesfric.feature.identity.data.SessionState
import dev.lesfric.feature.reflect.commit.data.Scheduled
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/** The home screen widgets: the timer, and today's tasks. */
object Widgets {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var pending: Job? = null

    /** Something changed: redraw whatever widgets are on the home screen. */
    fun refresh(context: Context) {
        val app = context.applicationContext as? LesfricApp ?: return
        // Changes tend to come in bunches, and one redraw covers them all.
        pending?.cancel()
        pending = scope.launch {
            delay(500)
            render(app)
        }
    }

    /** Does [work] and redraws, keeping the process alive until it has. */
    internal fun BroadcastReceiver.inBackground(context: Context, work: suspend (LesfricApp) -> Unit = {}) {
        val app = context.applicationContext as? LesfricApp ?: return
        val result = goAsync()
        scope.launch {
            try {
                withTimeout(9_000) {
                    try {
                        work(app)
                    } catch (e: CancellationException) {
                        throw e
                    } catch (_: Exception) {
                        // The redraw below shows how things stand, which is that nothing changed.
                    }
                    render(app)
                }
            } finally {
                result.finish()
            }
        }
    }

    private fun ids(context: Context, provider: Class<*>): IntArray =
        AppWidgetManager.getInstance(context)?.getAppWidgetIds(ComponentName(context, provider)) ?: IntArray(0)

    private suspend fun render(app: LesfricApp) {
        val timers = ids(app, TimerWidget::class.java)
        val days = ids(app, TodayWidget::class.java)
        if (timers.isNotEmpty()) renderTimer(app, timers)
        if (days.isNotEmpty()) renderToday(app, days)
    }

    private fun open(context: Context): PendingIntent = PendingIntent.getActivity(
        context, 0, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE,
    )

    private fun broadcast(context: Context, intent: Intent): PendingIntent =
        PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    private fun problem(app: LesfricApp) =
        if (app.container.auth.state.value == SessionState.SignedOut) "Open lesfric to sign in" else "Can’t reach the server"

    private suspend fun renderTimer(app: LesfricApp, ids: IntArray) {
        val views = RemoteViews(app.packageName, R.layout.widget_timer)
        views.setOnClickPendingIntent(android.R.id.background, open(app))
        try {
            val entry = app.container.chronicle.refreshTimer()
            if (entry == null) {
                views.setViewVisibility(R.id.widget_clock, View.GONE)
                views.setTextViewText(R.id.widget_title, "Nothing running")
                views.setTextViewText(R.id.widget_button, "Start")
                views.setOnClickPendingIntent(R.id.widget_button, broadcast(app, Intent(app, TimerStartReceiver::class.java)))
            } else {
                val since = System.currentTimeMillis() - Instant.parse(entry.start).toEpochMilli()
                views.setViewVisibility(R.id.widget_clock, View.VISIBLE)
                views.setChronometer(R.id.widget_clock, SystemClock.elapsedRealtime() - since, null, true)
                views.setTextViewText(R.id.widget_title, entry.title ?: entry.task?.name ?: "Running")
                views.setTextViewText(R.id.widget_button, "Stop")
                views.setOnClickPendingIntent(R.id.widget_button, broadcast(app, Intent(app, TimerStopReceiver::class.java)))
            }
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            views.setViewVisibility(R.id.widget_clock, View.GONE)
            views.setTextViewText(R.id.widget_title, problem(app))
            views.setTextViewText(R.id.widget_button, "Open")
            views.setOnClickPendingIntent(R.id.widget_button, open(app))
        }
        AppWidgetManager.getInstance(app).updateAppWidget(ids, views)
    }

    private suspend fun renderToday(app: LesfricApp, ids: IntArray) {
        val manager = AppWidgetManager.getInstance(app)
        var tasks: List<Scheduled>? = null
        var date = LocalDate.now()
        var note: String? = null
        try {
            val auth = app.container.auth
            // In a process just started for this, the first request is what signs in.
            if (auth.state.value !is SessionState.SignedIn) app.container.chronicle.refreshTimer()
            val zone = (auth.state.value as? SessionState.SignedIn)?.user?.timezone ?: ZoneId.systemDefault().id
            val today = Dates.today(zone)
            date = LocalDate.parse(today)
            tasks = app.container.commit.calendar(today, today).scheduled
                .filter { it.date == today }
                // What is left to do comes first, in the order of the day.
                .sortedWith(compareBy<Scheduled> { it.done }.thenBy { it.start ?: Int.MAX_VALUE })
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            note = problem(app)
        }
        val hour = LocalTime.now().hour
        val sky = sky(hour)
        val ink = if (dusky(hour)) Color.WHITE else Color.parseColor("#101216")
        for (id in ids) {
            val height = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 180)
            val room = ((height - 96) / 40).coerceIn(0, 10)
            val views = RemoteViews(app.packageName, R.layout.widget_today)
            views.setOnClickPendingIntent(android.R.id.background, open(app))
            views.setOnClickPendingIntent(R.id.widget_sky_box, broadcast(app, Intent(app, WidgetRefreshReceiver::class.java)))
            views.setImageViewBitmap(R.id.widget_sky, sky)
            views.setTextColor(R.id.widget_day, ink)
            views.setTextColor(R.id.widget_count, ink)
            views.setTextViewText(R.id.widget_day, date.format(DateTimeFormatter.ofPattern("EEEE d", Locale.US)))
            val list = tasks
            views.setTextViewText(
                R.id.widget_count,
                when {
                    list == null -> note
                    list.isEmpty() -> "Nothing picked for today"
                    else -> "${list.count { it.done }} of ${list.size} done" +
                        if (list.size > room) "  ·  ${list.size - room} more in the app" else ""
                },
            )
            views.removeAllViews(R.id.widget_tasks)
            list.orEmpty().take(room).forEach { item ->
                val row = RemoteViews(app.packageName, R.layout.widget_task_row)
                row.setTextViewText(R.id.widget_task, item.task.name)
                row.setTextViewText(R.id.widget_time, item.start?.let { "%02d:%02d".format(it / 60, it % 60) }.orEmpty())
                row.setImageViewResource(R.id.widget_tick, if (item.done) R.drawable.widget_done else R.drawable.widget_open)
                row.setContentDescription(R.id.widget_tick, "${if (item.done) "Mark not done" else "Mark done"}: ${item.task.name}")
                val tick = Intent(app, TaskTickReceiver::class.java)
                    // Extras don't tell two intents apart, so the address has to.
                    .setData(Uri.parse("lesfric://tick/${item.task.id}"))
                    .putExtra("task", item.task.id)
                    .putExtra("recurring", item.task.kind == "recurring")
                    .putExtra("done", item.done)
                    .putExtra("date", item.date)
                row.setOnClickPendingIntent(R.id.widget_tick, broadcast(app, tick))
                views.addView(R.id.widget_tasks, row)
            }
            manager.updateAppWidget(id, views)
        }
    }

    private fun dusky(hour: Int) = hour >= 17 || hour < 5

    /** Hills under a sun or a moon, in the greys of the app's landscapes. */
    private fun sky(hour: Int): Bitmap {
        val w = 720f
        val h = 180f
        val bitmap = Bitmap.createBitmap(w.toInt(), h.toInt(), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        val colors = when {
            hour in 5..10 -> listOf("#E6E8ED", "#D3D7DE", "#BCC1CB", "#A2A8B3")
            hour in 11..16 -> listOf("#EFF1F4", "#DADDE3", "#BEC3CC", "#9CA2AD")
            hour in 17..19 -> listOf("#6C7280", "#565C69", "#424752", "#31353E")
            else -> listOf("#1B1E25", "#262A33", "#1F222A", "#14161B")
        }.map(Color::parseColor)
        canvas.clipPath(Path().apply { addRoundRect(RectF(0f, 0f, w, h), 36f, 36f, Path.Direction.CW) })
        canvas.drawColor(colors[0])
        paint.color = Color.argb(235, 255, 255, 255)
        // The sun crosses the sky through the day.
        val across = if (hour in 5..19) (hour - 5) / 14f else 0.7f
        canvas.drawCircle(w * (0.55f + 0.35f * across), if (hour in 11..16) 46f else 66f, 26f, paint)
        for (i in 1..3) {
            val base = 70f + i * 28f
            val rise = 46f - i * 8f
            paint.color = colors[i]
            canvas.drawPath(
                Path().apply {
                    moveTo(0f, base)
                    cubicTo(w * 0.2f, base - rise, w * 0.35f, base - rise * 0.2f, w * 0.55f, base)
                    cubicTo(w * 0.72f, base + rise * 0.4f, w * 0.85f, base - rise, w, base - rise * 0.5f)
                    lineTo(w, h)
                    lineTo(0f, h)
                    close()
                },
                paint,
            )
        }
        return bitmap
    }
}

private fun BroadcastReceiver.redraw(context: Context) = with(Widgets) { inBackground(context) }

class TimerWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = redraw(context)
}

class TodayWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = redraw(context)

    // A resize changes how many tasks fit.
    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) = redraw(context)
}

class WidgetRefreshReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = redraw(context)
}

class TimerStartReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = with(Widgets) {
        inBackground(context) { app ->
            app.container.chronicle.startTimer(buildJsonObject {})
            TimerNotification.sync(app, app.container.chronicle.timer.value)
        }
    }
}

class TaskTickReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val task = intent.getStringExtra("task") ?: return
        val date = intent.getStringExtra("date") ?: return
        val done = intent.getBooleanExtra("done", false)
        val recurring = intent.getBooleanExtra("recurring", false)
        with(Widgets) {
            inBackground(context) { app ->
                val commit = app.container.commit
                if (recurring) commit.setDone(task, date, !done)
                else commit.updateTask(task, buildJsonObject { put("status", if (done) "started" else "completed") })
            }
        }
    }
}
