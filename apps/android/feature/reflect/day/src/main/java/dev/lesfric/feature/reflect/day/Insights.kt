package dev.lesfric.feature.reflect.day

import dev.lesfric.core.network.Dates
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.abs
import kotlin.math.roundToInt

// Patterns computed from what has been recorded. Keep in step with the web's insights.ts.

/** How many days with feelings it takes before any mood pattern is shown. */
internal const val MIN_DAYS = 14
/** How many days each side of a comparison needs. */
internal const val MIN_SIDE = 5

internal class Day(val date: String) {
    var mood: Double? = null
    var ms = 0L
    var socialMs = 0L
    val categories = mutableMapOf<String, Long>()
    /** Time per top-level goal. */
    val goals = mutableMapOf<String, Long>()
    val people = mutableSetOf<String>()
}

internal class Names(val categories: Map<String, String>, val goals: Map<String, String>, val people: Map<String, String>)

internal fun localDate(iso: String, zone: ZoneId): String = Instant.parse(iso).atZone(zone).toLocalDate().toString()

/** Every goal's top-level ancestor. */
internal fun rootsOf(goals: List<Goal>): Map<String, String> {
    val parent = goals.associate { it.id to it.parentGoalId }
    return goals.associate { goal ->
        var id = goal.id
        var steps = 0
        while (steps++ < 1000) id = parent[id] ?: break
        goal.id to id
    }
}

internal fun buildDays(data: Records, zone: ZoneId, now: Long): Map<String, Day> {
    val days = mutableMapOf<String, Day>()
    fun day(date: String) = days.getOrPut(date) { Day(date) }
    val roots = rootsOf(data.goals)
    for (e in data.entries) {
        // An entry counts towards the day it started on.
        val d = day(localDate(e.start, zone))
        val ms = maxOf(0, (e.end?.let { Instant.parse(it).toEpochMilli() } ?: now) - Instant.parse(e.start).toEpochMilli())
        d.ms += ms
        if (e.personIds.isNotEmpty()) d.socialMs += ms
        for (part in e.shares()) {
            val share = (ms * part.weight).toLong()
            part.categoryId?.let { d.categories[it] = (d.categories[it] ?: 0) + share }
            part.task?.goalId?.let { roots[it] }?.let { d.goals[it] = (d.goals[it] ?: 0) + share }
        }
    }
    for (i in data.interactions) {
        val date = i.start?.let { localDate(it, zone) } ?: i.date ?: continue
        day(date).people += i.personIds
    }
    val tones = data.types.associate { it.id to it.tone }
    data.feelings.filter { it.feelingTypeId in tones }.groupBy { localDate(it.at, zone) }.forEach { (date, list) ->
        day(date).mood = list.map { tones.getValue(it.feelingTypeId) }.average()
    }
    return days
}

internal class Factor(val key: String, val name: String, val kind: String)

private fun factorsOf(day: Day, names: Names): List<Factor> =
    day.categories.keys.mapNotNull { id -> names.categories[id]?.let { Factor("c:$id", it, "category") } } +
        day.goals.keys.mapNotNull { id -> names.goals[id]?.let { Factor("g:$id", it, "goal") } } +
        day.people.mapNotNull { id -> names.people[id]?.let { Factor("p:$id", it, "person") } }

internal class Lift(val factor: Factor, val with: Double, val without: Double, val withDays: Int, val withoutDays: Int)

internal fun liftsAndDrains(days: Map<String, Day>, names: Names): List<Lift> {
    val rated = days.values.filter { it.mood != null }
    if (rated.size < MIN_DAYS) return emptyList()
    val seen = mutableMapOf<String, Pair<Factor, MutableSet<String>>>()
    for (d in rated) for (f in factorsOf(d, names)) seen.getOrPut(f.key) { f to mutableSetOf() }.second += d.date
    return seen.values.mapNotNull { (factor, dates) ->
        val (yes, no) = rated.partition { it.date in dates }
        if (yes.size < MIN_SIDE || no.size < MIN_SIDE) null
        else Lift(factor, yes.map { it.mood!! }.average(), no.map { it.mood!! }.average(), yes.size, no.size)
    }.sortedByDescending { abs(it.with - it.without) }
}

internal class Bucket(val label: String, val average: Double?, val count: Int)
internal class Rhythm(val hours: List<Bucket>, val weekdays: List<Bucket>, val days: Int)

private val hourLabels = listOf("Night", "Early morning", "Morning", "Afternoon", "Evening", "Late evening")
private val weekdayLabels = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")

internal fun moodRhythm(feelings: List<Feeling>, types: List<FeelingType>, zone: ZoneId): Rhythm {
    val tones = types.associate { it.id to it.tone }
    val hours = List(6) { mutableListOf<Int>() }
    val weekdays = List(7) { mutableListOf<Int>() }
    val dates = mutableSetOf<String>()
    for (f in feelings) {
        val tone = tones[f.feelingTypeId] ?: continue
        val at = Instant.parse(f.at).atZone(zone)
        dates += at.toLocalDate().toString()
        if (!f.untimed) hours[at.hour / 4] += tone
        weekdays[at.dayOfWeek.value - 1] += tone
    }
    fun buckets(labels: List<String>, xs: List<List<Int>>) =
        labels.mapIndexed { i, label -> Bucket(label, xs[i].takeIf { it.isNotEmpty() }?.average(), xs[i].size) }
    return Rhythm(buckets(hourLabels, hours), buckets(weekdayLabels, weekdays), dates.size)
}

internal class Precursor(val factor: Factor, val beforeBad: Double, val beforeOther: Double, val badDays: Int, val otherDays: Int)

/** What is more, or less, common on the day before a low day than before other days. */
internal fun beforeBadDays(days: Map<String, Day>, names: Names): List<Precursor> {
    val rated = days.values.filter { it.mood != null }
    if (rated.size < MIN_DAYS) return emptyList()
    val (bad, other) = rated.partition { it.mood!! < -0.66 }
    if (bad.size < MIN_SIDE || other.size < MIN_SIDE) return emptyList()
    fun count(group: List<Day>): Map<String, Pair<Factor, Int>> {
        val out = mutableMapOf<String, Pair<Factor, Int>>()
        for (d in group) {
            val prev = days[Dates.addDays(d.date, -1)] ?: continue
            for (f in factorsOf(prev, names)) out[f.key] = f to ((out[f.key]?.second ?: 0) + 1)
        }
        return out
    }
    val b = count(bad)
    val o = count(other)
    return (b.keys + o.keys).mapNotNull { key ->
        val factor = (b[key] ?: o[key])!!.first
        val beforeBad = (b[key]?.second ?: 0).toDouble() / bad.size
        val beforeOther = (o[key]?.second ?: 0).toDouble() / other.size
        if (abs(beforeBad - beforeOther) < 0.2) null else Precursor(factor, beforeBad, beforeOther, bad.size, other.size)
    }.sortedByDescending { abs(it.beforeBad - it.beforeOther) }
}

/** [share] is of the time given to goals, [ofAll] of everything tracked. */
internal class SayDo(val id: String, val name: String, val rank: Int, val minutes: Int, val share: Double, val ofAll: Double)

/** Each goal in play, in priority order, with its share of the time given to goals. */
internal fun sayVsDo(days: Map<String, Day>, goals: List<Goal>, since: String): List<SayDo> {
    val ms = mutableMapOf<String, Long>()
    var all = 0L
    for (d in days.values) {
        if (d.date < since) continue
        all += d.ms
        for ((id, x) in d.goals) ms[id] = (ms[id] ?: 0) + x
    }
    val roots = goals.filter { it.parentGoalId == null && (it.status == "active" || it.status == "paused") }.sortedBy { it.priority }
    val total = roots.sumOf { ms[it.id] ?: 0 }
    return roots.mapIndexed { i, g ->
        val own = ms[g.id] ?: 0
        SayDo(g.id, g.name, i + 1, (own / 60_000.0).roundToInt(), if (total > 0) own.toDouble() / total else 0.0, if (all > 0) own.toDouble() / all else 0.0)
    }
}

internal class Load(val label: String, val max: Int, var days: Int = 0, var planned: Int = 0, var done: Int = 0)
internal class Follow(val planned: Int, val done: Int, val byLoad: List<Load>)

/** Of the tasks put on past days, how many were done on that day. */
internal fun intendedVsActual(scheduled: List<Scheduled>, tasks: List<Task>, today: String, zone: ZoneId): Follow {
    val completed = tasks.mapNotNull { t -> t.completedAt?.let { t.id to localDate(it, zone) } }.toMap()
    // One task counts once per day, however many blocks it was given.
    val byDay = mutableMapOf<String, MutableMap<String, Boolean>>()
    for (s in scheduled) {
        if (s.date >= today) continue
        byDay.getOrPut(s.date) { mutableMapOf() }[s.task.id] =
            if (s.task.kind == "recurring") s.done else completed[s.task.id] == s.date
    }
    val byLoad = listOf(Load("1–2 tasks", 2), Load("3–4 tasks", 4), Load("5 or more", Int.MAX_VALUE))
    var planned = 0
    var done = 0
    for (day in byDay.values) {
        val d = day.values.count { it }
        planned += day.size
        done += d
        byLoad.first { day.size <= it.max }.let {
            it.days++
            it.planned += day.size
            it.done += d
        }
    }
    return Follow(planned, done, byLoad)
}

internal class Avoided(val id: String, val name: String, val days: Int, val minutes: Int)

/** Open tasks that were put on three or more past days and got under half an hour. */
internal fun avoidedTasks(scheduled: List<Scheduled>, tasks: List<Task>, entries: List<Entry>, today: String, now: Long): List<Avoided> {
    val minutes = mutableMapOf<String, Double>()
    for (e in entries.flatMap { it.shares() }) {
        val task = e.task ?: continue
        minutes[task.id] = (minutes[task.id] ?: 0.0) +
            ((e.end?.let { Instant.parse(it).toEpochMilli() } ?: now) - Instant.parse(e.start).toEpochMilli()) / 60_000.0 * e.weight
    }
    val days = scheduled.filter { it.date < today }.groupBy { it.task.id }.mapValues { (_, list) -> list.map { it.date }.toSet().size }
    return tasks
        .filter { it.kind == "one_off" && it.status != "completed" && it.status != "cancelled" }
        .map { Avoided(it.id, it.name, days[it.id] ?: 0, (minutes[it.id] ?: 0.0).roundToInt()) }
        .filter { it.days >= 3 && it.minutes < 30 }
        .sortedByDescending { it.days }
}

internal class GoalFeel(val id: String, val name: String, val average: Double, val days: Int, val overall: Double)

/** How days with time on each top-level goal felt, next to how days feel overall. */
internal fun howGoalsFeel(days: Map<String, Day>, names: Names): List<GoalFeel> {
    val rated = days.values.filter { it.mood != null }
    if (rated.isEmpty()) return emptyList()
    val overall = rated.map { it.mood!! }.average()
    return names.goals.mapNotNull { (id, name) ->
        val xs = rated.filter { id in it.goals }.map { it.mood!! }
        if (xs.size < MIN_SIDE) null else GoalFeel(id, name, xs.average(), xs.size, overall)
    }.sortedByDescending { it.average }
}

internal class MonthChapter(
    val month: String,
    val hours: Int,
    val socialHours: Int,
    val mood: Double?,
    val moodDays: Int,
    val top: String?,
    val shifts: MutableList<String> = mutableListOf(),
)

/** Month by month, newest first, for every month that has anything recorded. */
internal fun chapters(days: Map<String, Day>, names: Names): List<MonthChapter> {
    var previous: MonthChapter? = null
    return days.values.groupBy { it.date.take(7) }.toSortedMap().map { (month, list) ->
        val moods = list.mapNotNull { it.mood }
        val categories = mutableMapOf<String, Long>()
        for (d in list) for ((id, ms) in d.categories) categories[id] = (categories[id] ?: 0) + ms
        val chapter = MonthChapter(
            month,
            (list.sumOf { it.ms } / 3_600_000.0).roundToInt(),
            (list.sumOf { it.socialMs } / 3_600_000.0).roundToInt(),
            moods.takeIf { it.isNotEmpty() }?.average(),
            moods.size,
            categories.maxByOrNull { it.value }?.let { names.categories[it.key] },
        )
        previous?.let { before ->
            fun change(now: Int, was: Int, what: String) {
                if (was < 5 && now < 5) return
                if (now >= was * 1.5) chapter.shifts += "$what up from ${was}h"
                else if (now <= was / 1.5) chapter.shifts += "$what down from ${was}h"
            }
            change(chapter.hours, before.hours, "Tracked time")
            change(chapter.socialHours, before.socialHours, "Time with people")
            val a = chapter.mood
            val b = before.mood
            if (a != null && b != null && chapter.moodDays >= MIN_SIDE && before.moodDays >= MIN_SIDE && abs(a - b) >= 1.5) {
                chapter.shifts += if (a > b) "Felt clearly better" else "Felt clearly worse"
            }
        }
        previous = chapter
        chapter
    }.reversed()
}

/** "+1.2", "−0.4", "0.0" */
internal fun signed(x: Double): String {
    val text = "%.1f".format(java.util.Locale.US, abs(x))
    return when {
        text == "0.0" -> text
        x > 0 -> "+$text"
        else -> "−$text"
    }
}

/** "45m", "2h", "2h 05m" */
internal fun hoursText(minutes: Int): String {
    if (minutes < 60) return "${minutes}m"
    val m = minutes % 60
    return "${minutes / 60}h" + if (m > 0) " ${m.toString().padStart(2, '0')}m" else ""
}

/** A year of records, with its days and the names to label them. */
internal class Year(val records: Records, val days: Map<String, Day>, val names: Names) {
    companion object {
        fun of(records: Records, timezone: String): Year {
            val roots = rootsOf(records.goals).values.toSet()
            val names = Names(
                records.categories.associate { it.id to it.name },
                records.goals.filter { it.id in roots }.associate { it.id to it.name },
                records.people.associate { it.id to it.name },
            )
            return Year(records, buildDays(records, ZoneId.of(timezone), System.currentTimeMillis()), names)
        }
    }
}

internal fun mondayOf(date: String): String = Dates.addDays(date, -(LocalDate.parse(date).dayOfWeek.value - 1L))
