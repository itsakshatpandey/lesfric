package dev.lesfric.feature.collect

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import kotlin.math.roundToInt

data class Live(
    val label: String,
    val since: Long,
    val focus: Int,
    val pending: String?,
    val by: List<Distraction> = emptyList(),
    val deviceId: String = "",
    val start: String = "",
    val title: String? = null,
    val categoryId: String? = null,
    val taskId: String? = null,
    /** Set when it was said what this is. */
    val activityId: String? = null,
    /** Whether it is known by an app or site, which then belongs to what it is renamed to. */
    val matched: Boolean = false,
    /** When the device saw it begin, which is later than [start] if it was pulled back. */
    val ownStart: String = start,
) {
    val distractedSeconds get() = by.filter { it.counted }.sumOf { it.seconds }
}

/** [counted] is false for one chosen not to count as distraction. */
data class Distraction(
    val label: String,
    val seconds: Long,
    val visits: Int,
    val counted: Boolean = true,
    /** When it was open, on any device, from and to. Only sent for a time entry. */
    val at: List<Pair<Long, Long>> = emptyList(),
)

/** [upTo] is how far the server has heard from it. */
data class Device(val id: String, val name: String, val upTo: Long = 0)

/** A stretch as a device's own timer saw it, reviewed or not. */
data class Block(
    val start: Long,
    val end: Long,
    val label: String,
    val focus: Int,
    val short: Boolean,
    val apps: List<Distraction>,
)

data class Track(val deviceId: String, val name: String, val blocks: List<Block>)

data class Entry(val id: String, val start: Long, val end: Long?, val label: String)

data class Discarded(val id: String, val start: Long, val end: Long)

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
    /** The device it was tracked on, if Collect made it. */
    val deviceId: String? = null,
    val startIso: String = "",
    val endIso: String = "",
) {
    /** The focus left when only [ticked] apps count. Two devices at once cost a moment once. */
    fun focusWith(ticked: Set<String>): Int {
        var lost = 0L
        var upTo = Long.MIN_VALUE
        by.filter { it.label in ticked }.flatMap { it.at }.sortedBy { it.first }.forEach { (from, to) ->
            lost += (to - maxOf(from, upTo)).coerceAtLeast(0)
            upTo = maxOf(upTo, to)
        }
        val all = (end - start).coerceAtLeast(1)
        return ((all - lost).coerceAtLeast(0) * 100.0 / all).roundToInt()
    }
}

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
    val deviceId: String = "",
    val detours: List<Distraction> = emptyList(),
) {
    val from get() = Instant.parse(start).toEpochMilli()
    val to get() = Instant.parse(end).toEpochMilli()
    val key get() = "$deviceId $start"
}

/** A change to the drafts made on screen, before anything is approved. */
sealed interface Edit {
    data class Join(val key: String) : Edit
    data class Split(val key: String, val at: Long) : Edit
}

/** The next draft of the same device, which is the one that can be joined on. */
fun nextOnDevice(drafts: List<Draft>, draft: Draft): Draft? =
    drafts.drop(drafts.indexOf(draft) + 1).firstOrNull { it.deviceId == draft.deviceId }

/** Drafts of other devices that cover some of the same time. */
fun rivals(drafts: List<Draft>, draft: Draft): List<Draft> =
    drafts.filter { it.deviceId != draft.deviceId && it.from < draft.to && it.to > draft.from }

private fun join(a: Draft, b: Draft): Draft {
    val first = a.to - a.from
    val second = b.to - b.from
    return a.copy(
        end = b.end,
        focus = ((a.focus * first + b.focus * second + (first + second) / 2) / (first + second)).toInt(),
        detours = (a.detours + b.detours).groupBy { it.label }.map { (label, all) ->
            Distraction(label, all.sumOf { it.seconds }, 0, all.any { it.counted })
        },
        devices = (a.devices + b.devices).distinct(),
        existing = (a.existing + b.existing).distinct(),
        existingNames = (a.existingNames + b.existingNames).distinct(),
    )
}

fun applyEdits(drafts: List<Draft>, edits: List<Edit>): List<Draft> = edits.fold(drafts) { out, edit ->
    val key = when (edit) {
        is Edit.Join -> edit.key
        is Edit.Split -> edit.key
    }
    val draft = out.firstOrNull { it.key == key } ?: return@fold out
    when (edit) {
        is Edit.Join -> nextOnDevice(out, draft)?.let { next ->
            out.filter { it !== next }.map { if (it === draft) join(draft, next) else it }
        } ?: out
        is Edit.Split -> if (edit.at <= draft.from || edit.at >= draft.to) out else out.flatMap {
            val at = Instant.ofEpochMilli(edit.at).toString()
            if (it === draft) listOf(draft.copy(end = at), draft.copy(start = at)) else listOf(it)
        }
    }
}

fun describeDetours(detours: List<Distraction>): String {
    val parts = detours.filter { it.counted && it.seconds >= 30 }
        .map { "${it.label} ${maxOf(1, (it.seconds + 30) / 60)} min" }
    return if (parts.isEmpty()) "" else "Distracted by ${parts.joinToString()}"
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
    val lives: List<Live> = emptyList(),
    val tracked: List<Track> = emptyList(),
    val entries: List<Entry> = emptyList(),
    val discarded: List<Discarded> = emptyList(),
    val leftovers: List<Distraction> = emptyList(),
    val devices: List<Device> = emptyList(),
    /** As the server worked it out, which knows the categories left out of it. */
    val sentFocus: Int? = null,
    /** Whether the server said, even if only that there is none. */
    val knowsFocus: Boolean = false,
) {
    val distractedSeconds get() = distractions.sumOf { it.seconds }

    /** Null while nothing has been tracked. */
    val focus: Int?
        get() = if (knowsFocus) sentFocus
        else if (trackedSeconds <= 0) null
        else (100 - distractedSeconds * 100 / trackedSeconds).toInt().coerceIn(0, 100)
}

private fun JSONArray?.objects() = (0 until (this?.length() ?: 0)).map { this!!.getJSONObject(it) }

private fun detoursOf(list: JSONArray?) = list.objects().map {
    Distraction(
        it.getString("label"), it.getLong("seconds"), 0, it.optBoolean("counted", true),
        it.optJSONArray("at").objects().map { x -> x.time("start") to x.time("end") },
    )
}

fun liveOf(it: JSONObject) = Live(
    it.getString("label"),
    Instant.parse(it.getString("start")).toEpochMilli(),
    it.getInt("focus"),
    it.textOrNull("pending"),
    detoursOf(it.optJSONArray("detours")),
    it.optString("deviceId"),
    it.getString("start"),
    it.textOrNull("title"),
    it.textOrNull("categoryId"),
    it.textOrNull("taskId"),
    it.textOrNull("activityId"),
    it.optJSONObject("match") != null,
    it.textOrNull("ownStart") ?: it.getString("start"),
)

private fun JSONObject.textOrNull(name: String) = if (isNull(name)) null else optString(name)

private fun JSONObject.time(name: String) = Instant.parse(getString(name)).toEpochMilli()

private fun draftOf(d: JSONObject): Draft {
    val existing = d.optJSONArray("existing").objects()
    return Draft(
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
        d.optString("deviceId"),
        detoursOf(d.optJSONArray("detours")),
    )
}

fun dayOf(json: JSONObject): Day {
    val drafts = json.optJSONArray("drafts").objects().filter { !it.optBoolean("covered") }.map(::draftOf)
    return Day(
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
                detoursOf(a.optJSONArray("by")),
                a.textOrNull("deviceId"),
                a.getString("start"),
                a.getString("end"),
            )
        },
        live = json.optJSONObject("live")?.let(::liveOf),
        lives = json.optJSONArray("lives").objects().map(::liveOf),
        tracked = json.optJSONArray("tracked").objects().map { t ->
            Track(
                t.getString("deviceId"),
                t.getString("name"),
                t.optJSONArray("blocks").objects().map {
                    Block(
                        it.time("start"), it.time("end"), it.getString("label"), it.getInt("focus"),
                        it.optBoolean("short"), detoursOf(it.optJSONArray("apps")),
                    )
                },
            )
        },
        entries = json.optJSONArray("entries").objects().map {
            Entry(it.getString("id"), it.time("start"), if (it.isNull("end")) null else it.time("end"), it.getString("label"))
        },
        discarded = json.optJSONArray("discarded").objects().map {
            Discarded(it.getString("id"), it.time("start"), it.time("end"))
        },
        leftovers = detoursOf(json.optJSONArray("leftovers")),
        devices = json.optJSONArray("devices").objects().map { Device(it.getString("id"), it.getString("name"), it.optString("upTo").let { at -> if (at.isEmpty()) 0 else Instant.parse(at).toEpochMilli() }) },
        trackedSeconds = json.optLong("trackedSeconds"),
        distractions = json.optJSONArray("distractions").objects().map {
            Distraction(it.getString("label"), it.getLong("seconds"), it.getInt("visits"))
        },
        drafts = drafts,
        toReview = drafts.size,
        allDevices = true,
        sentFocus = if (json.isNull("focus")) null else json.getInt("focus"),
        knowsFocus = json.has("focus"),
    )
}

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
