package dev.lesfric.feature.collect

import android.content.Context
import org.json.JSONObject
import java.io.File
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/** Raw events, one JSON object per line and one file per day, in the app's private storage. */
object LogStore {
    private fun dir(context: Context) = File(context.filesDir, "collect-log").apply { mkdirs() }

    @Synchronized
    fun append(context: Context, events: List<JSONObject>) {
        events.groupBy { dayOf(it.getLong("ts")) }.forEach { (day, rows) ->
            File(dir(context), "$day.jsonl").appendText(rows.joinToString("") { "$it\n" })
        }
    }

    fun add(context: Context, type: String, fill: JSONObject.() -> Unit = {}) =
        append(context, listOf(event(System.currentTimeMillis(), type, fill)))

    fun event(ts: Long, type: String, fill: JSONObject.() -> Unit = {}): JSONObject =
        JSONObject().put("ts", ts).put("t", type).apply(fill)

    @Synchronized
    fun readAll(context: Context): String =
        dir(context).listFiles().orEmpty().sortedBy { it.name }.joinToString("") { it.readText() }

    @Synchronized
    fun readDay(context: Context, day: LocalDate): List<JSONObject> {
        val file = File(dir(context), "$day.jsonl")
        if (!file.exists()) return emptyList()
        return file.readLines()
            .mapNotNull { runCatching { JSONObject(it) }.getOrNull() }
            .sortedBy { it.getLong("ts") }
    }

    private fun dayOf(ts: Long): LocalDate =
        Instant.ofEpochMilli(ts).atZone(ZoneId.systemDefault()).toLocalDate()
}
