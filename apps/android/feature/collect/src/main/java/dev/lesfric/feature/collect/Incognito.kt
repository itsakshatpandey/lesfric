package dev.lesfric.feature.collect

import android.content.Context

/**
 * The stretches spent in Chrome's incognito. Nothing Chrome does inside them is logged: one `off`
 * row stops the clock where a stretch begins.
 */
object Incognito {
    const val CHROME = "com.android.chrome"
    private const val KEPT = 200

    private fun prefs(context: Context) = context.getSharedPreferences("incognito", Context.MODE_PRIVATE)

    @Synchronized
    fun enter(context: Context) {
        val prefs = prefs(context)
        if (prefs.getLong("since", 0) != 0L) return
        val now = System.currentTimeMillis()
        prefs.edit().putLong("since", now).commit()
        LogStore.append(context, listOf(LogStore.event(now, "off")))
    }

    /** `back` says Chrome is still in front, so its time starts counting again. */
    @Synchronized
    fun leave(context: Context, back: Boolean) {
        val prefs = prefs(context)
        val since = prefs.getLong("since", 0)
        if (since == 0L) return
        val now = System.currentTimeMillis()
        val past = (past(context) + listOf(since..now)).takeLast(KEPT)
        prefs.edit()
            .putLong("since", 0)
            .putString("past", past.joinToString(",") { "${it.first}-${it.last}" })
            .commit()
        if (back) {
            LogStore.add(context, "open") { put("app", CHROME) }
        }
    }

    /** Oldest first. One still going on has no end yet. */
    @Synchronized
    fun periods(context: Context): List<LongRange> {
        val since = prefs(context).getLong("since", 0)
        return if (since == 0L) past(context) else past(context) + listOf(since..Long.MAX_VALUE)
    }

    private fun past(context: Context): List<LongRange> =
        prefs(context).getString("past", "").orEmpty().split(',').filter { it.isNotEmpty() }.map {
            it.substringBefore('-').toLong()..it.substringAfter('-').toLong()
        }
}

/** Whether a row of Android's usage history belongs to an incognito stretch. */
fun hidden(app: String, ts: Long, periods: List<LongRange>) =
    app == Incognito.CHROME && periods.any { ts in it }
