package dev.lesfric.feature.collect

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant

data class Live(
    val label: String,
    val since: Long,
    val focus: Int,
    val pending: String?,
    val by: List<Distraction> = emptyList(),
) {
    val distractedSeconds get() = by.sumOf { it.seconds }
}

data class Distraction(val label: String, val seconds: Long, val visits: Int)

data class Visit(val start: Long, val end: Long, val label: String, val device: String)

/** A time entry that had distraction in it: the focus it has, and what that leaves. */
data class Affected(
    val id: String,
    val label: String,
    val start: Long,
    val end: Long,
    val focus: Int?,
    val next: Int,
    val by: List<Distraction>,
)

/** A stretch waiting to be approved. The times stay as the server sent them. */
data class Draft(
    val start: String,
    val end: String,
    val label: String,
    val title: String?,
    val categoryId: String?,
    val taskId: String?,
    val focus: Int,
    val unmapped: Boolean,
    val devices: List<String>,
    /** Ids of the entries already logged over it. */
    val existing: List<String>,
    val existingNames: List<String>,
    val isCall: Boolean,
) {
    val from get() = Instant.parse(start).toEpochMilli()
    val to get() = Instant.parse(end).toEpochMilli()
}

/** Today as the screen shows it: from the server for all devices, or from this one's own log. */
data class Day(
    val live: Live?,
    val trackedSeconds: Long,
    val distractions: List<Distraction>,
    val toReview: Int,
    val allDevices: Boolean,
    val log: List<Visit> = emptyList(),
    val affected: List<Affected> = emptyList(),
    val drafts: List<Draft> = emptyList(),
) {
    val distractedSeconds get() = distractions.sumOf { it.seconds }

    /** Null while nothing has been tracked. */
    val focus: Int?
        get() = if (trackedSeconds <= 0) null
        else (100 - distractedSeconds * 100 / trackedSeconds).toInt().coerceIn(0, 100)
}

private fun JSONArray?.objects() = (0 until (this?.length() ?: 0)).map { this!!.getJSONObject(it) }

fun liveOf(day: JSONObject): Live? = day.optJSONObject("live")?.let {
    Live(
        it.getString("label"),
        Instant.parse(it.getString("start")).toEpochMilli(),
        it.getInt("focus"),
        if (it.isNull("pending")) null else it.optString("pending"),
        it.optJSONArray("detours").objects().map { d -> Distraction(d.getString("label"), d.getLong("seconds"), 0) },
    )
}

private fun JSONObject.textOrNull(name: String) = if (isNull(name)) null else optString(name)

private fun JSONObject.time(name: String) = Instant.parse(getString(name)).toEpochMilli()

fun dayOf(json: JSONObject) = Day(
    log = json.optJSONArray("distractionLog").objects().map {
        Visit(it.time("start"), it.time("end"), it.getString("label"), it.getString("device"))
    },
    affected = json.optJSONArray("affected").objects().map { a ->
        Affected(
            a.getString("id"),
            a.getString("label"),
            a.time("start"),
            a.time("end"),
            if (a.isNull("focus")) null else a.getInt("focus"),
            a.getInt("next"),
            a.optJSONArray("by").objects().map { Distraction(it.getString("label"), it.getLong("seconds"), 0) },
        )
    },
    live = liveOf(json),
    trackedSeconds = json.optLong("trackedSeconds"),
    distractions = json.optJSONArray("distractions").objects().map {
        Distraction(it.getString("label"), it.getLong("seconds"), it.getInt("visits"))
    },
    drafts = json.optJSONArray("drafts").objects().filter { !it.optBoolean("covered") }.map { d ->
        val existing = d.optJSONArray("existing").objects()
        Draft(
            d.getString("start"),
            d.getString("end"),
            d.getString("label"),
            d.textOrNull("title"),
            d.textOrNull("categoryId"),
            d.textOrNull("taskId"),
            d.getInt("focus"),
            d.optBoolean("unmapped"),
            d.optJSONArray("devices").let { list -> (0 until (list?.length() ?: 0)).map { list!!.getString(it) } },
            existing.map { it.getString("id") },
            existing.map { it.getString("label") },
            d.optJSONObject("match")?.optString("value") == "call",
        )
    },
    toReview = json.optJSONArray("drafts").objects().count { !it.optBoolean("covered") },
    allDevices = true,
)

private val distracting = listOf(
    "instagram" to "Insta", "reddit" to "Reddit", "youtube" to "YouTube", "facebook" to "Facebook",
    "linkedin" to "LinkedIn", "snapchat" to "Snapchat", "musically" to "TikTok", "tiktok" to "TikTok",
    "twitter" to "X", "netflix" to "Netflix", "primevideo" to "Prime Video", "hotstar" to "Hotstar",
)

/** The name of the distraction an app or site is, or null if it isn't one. */
fun distractionName(appOrSite: String): String? =
    distracting.firstOrNull { it.first in appOrSite.lowercase() }?.second
        ?: "X".takeIf { appOrSite == "x.com" }

/** Today on this device alone, for when the server can't be asked. */
fun localDay(events: List<JSONObject>, now: Long): Day {
    var app: String? = null
    var screen = ""
    var since = 0L
    var tracked = 0L
    val sites = mutableMapOf<String, String>()
    val time = mutableMapOf<String, Long>()
    val visits = mutableMapOf<String, Int>()
    var last: String? = null
    val log = mutableListOf<Visit>()

    fun name() = app?.let { distractionName(sites[it].orEmpty()) ?: distractionName(it) }
    fun count(until: Long) {
        val current = app ?: return
        if (until <= since || "launcher" in current || current == "dev.collect") return
        tracked += until - since
        val name = name()
        if (name != null) {
            time.merge(name, until - since, Long::plus)
            if (name != last) {
                visits.merge(name, 1, Int::plus)
                log += Visit(since, until, name, "This device")
            } else {
                log[log.lastIndex] = log.last().copy(end = until)
            }
        }
        last = name
    }
    for (e in events) {
        val ts = e.getLong("ts")
        when (e.getString("t")) {
            "open" -> {
                count(ts)
                app = e.optString("app")
                screen = e.optString("screen")
                since = ts
            }
            "pause" -> if (e.optString("app") == app && e.optString("screen") == screen) {
                count(ts)
                app = null
            }
            "site" -> {
                count(ts)
                sites[e.optString("app")] = e.optString("site")
                since = ts
            }
            "screen_off", "shutdown", "off" -> {
                count(ts)
                app = null
                last = null
            }
        }
    }
    count(now)
    val list = time.entries.sortedByDescending { it.value }
        .map { Distraction(it.key, it.value / 1000, visits[it.key] ?: 1) }
    return Day(null, tracked / 1000, list, 0, allDevices = false, log = log)
}

fun length(seconds: Long): String {
    val minutes = (seconds + 30) / 60
    return if (minutes < 60) "${minutes}m" else "${minutes / 60}h ${"%02d".format(minutes % 60)}m"
}
