package dev.lesfric.feature.reflect.capture.ui

import dev.lesfric.core.network.Dates
import dev.lesfric.feature.reflect.capture.data.Feeling
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.sqrt

// How feelings have gone over a period. Keep in step with the web's feeling-stats.ts.

internal val statWeekdays = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
internal val timeBlocks = listOf("00–04", "04–08", "08–12", "12–16", "16–20", "20–24")

internal data class Average(val label: String, val count: Int, val average: Double?)

internal data class Bucket(val from: String, val average: Double?, val positive: Int, val neutral: Int, val negative: Int) {
    val count get() = positive + neutral + negative
}

internal data class TypeStats(
    val id: String,
    val count: Int,
    val share: Double,
    val previous: Int,
    val last: String,
    /** Typical days between the days it is felt, once there are three of them. */
    val everyDays: Double?,
    /** The weekday and time it comes up most, once there are three to go on. */
    val weekday: String?,
    val time: String?,
)

internal data class PersonFeeling(val id: String, val count: Int, val average: Double, val top: String)

internal data class Follows(val from: String, val to: String, val count: Int)

internal data class FeelingStats(
    val total: Int,
    val previousTotal: Int,
    val average: Double?,
    val previousAverage: Double?,
    val daysLogged: Int,
    val days: Int,
    val perDay: Double,
    val positive: Double,
    val neutral: Double,
    val negative: Double,
    val swing: Double?,
    val streak: Int,
    val best: Pair<String, Double>?,
    val worst: Pair<String, Double>?,
    /** "day", "week", "month" or "year". */
    val unit: String,
    val buckets: List<Bucket>,
    val types: List<TypeStats>,
    val weekdays: List<Average>,
    val times: List<Average>,
    val untimed: Int,
    val moments: List<Average>,
    val heat: List<List<Int>>,
    val about: List<Average>,
    val people: List<PersonFeeling>,
    val follows: List<Follows>,
    /** Lows that had something logged after them, and the share of those that were followed by a good one. */
    val recovery: Pair<Int, Double>?,
)

private class Point(val id: String, val date: String, val minutes: Int, val at: Long, val tone: Int, val felt: Feeling)

private fun weekdayOf(date: String) = LocalDate.parse(date).dayOfWeek.value - 1

private fun median(values: List<Int>): Double {
    val sorted = values.sorted()
    val mid = sorted.size / 2
    return if (sorted.size % 2 == 1) sorted[mid].toDouble() else (sorted[mid - 1] + sorted[mid]) / 2.0
}

/** The one that comes up most, if there is enough to say so. */
private fun usual(indices: List<Int>, labels: List<String>): String? {
    if (indices.size < 3) return null
    val counts = labels.indices.map { i -> indices.count { it == i } }
    return labels[counts.indexOf(counts.max())]
}

private fun points(feelings: List<Feeling>, tones: Map<String, Int>, zone: ZoneId): List<Point> =
    feelings.mapNotNull { f ->
        val tone = tones[f.feelingTypeId] ?: return@mapNotNull null
        val instant = Instant.parse(f.at)
        val time = instant.atZone(zone)
        Point(f.feelingTypeId, time.toLocalDate().toString(), time.hour * 60 + time.minute, instant.toEpochMilli(), tone, f)
    }.sortedBy { it.at }

private fun blockOf(p: Point) = minOf(5, p.minutes / 240)

private fun summary(label: String, list: List<Point>) =
    Average(label, list.size, list.takeIf { it.isNotEmpty() }?.map { it.tone }?.average())

private fun overTime(all: List<Point>, from: String, to: String): Pair<String, List<Bucket>> {
    val length = Dates.daysBetween(from, to).toInt() + 1
    val unit = if (length <= 45) "day" else if (length <= 190) "week" else if (length <= 1100) "month" else "year"
    fun keyOf(d: String) = when (unit) {
        "day" -> d
        "week" -> Dates.addDays(d, -weekdayOf(d).toLong())
        "month" -> d.take(7) + "-01"
        else -> d.take(4) + "-01-01"
    }
    val groups = linkedMapOf<String, MutableList<Point>>()
    for (i in 0 until length) groups.getOrPut(keyOf(Dates.addDays(from, i.toLong()))) { mutableListOf() }
    for (p in all) groups[keyOf(p.date)]?.add(p)
    return unit to groups.map { (key, list) ->
        Bucket(key, summary(key, list).average, list.count { it.tone > 0 }, list.count { it.tone == 0 }, list.count { it.tone < 0 })
    }
}

/** [previous] is the period before, to compare with, and empty for all time. */
internal fun feelingStats(
    feelings: List<Feeling>,
    previous: List<Feeling>,
    tones: Map<String, Int>,
    from: String,
    to: String,
    zone: ZoneId,
): FeelingStats {
    val all = points(feelings, tones, zone)
    val before = points(previous, tones, zone)
    fun share(test: (Int) -> Boolean) = if (all.isEmpty()) 0.0 else all.count { test(it.tone) }.toDouble() / all.size

    val days = all.groupBy { it.date }.map { (date, list) -> date to list.map { it.tone }.average() }.sortedBy { it.first }
    var streak = 0
    var run = 0
    days.forEachIndexed { i, (date, _) ->
        run = if (i > 0 && Dates.daysBetween(days[i - 1].first, date).toInt() == 1) run + 1 else 1
        streak = maxOf(streak, run)
    }
    val ranked = days.sortedByDescending { it.second }
    val average = all.takeIf { it.isNotEmpty() }?.map { it.tone }?.average()
    // How far a feeling usually sits from the average: low is steady, high is up and down.
    val swing = if (average == null || all.size < 2) null else sqrt(all.map { (it.tone - average) * (it.tone - average) }.average())

    val types = all.groupBy { it.id }.map { (id, list) ->
        val dates = list.map { it.date }.distinct()
        TypeStats(
            id, list.size, list.size.toDouble() / all.size, before.count { it.id == id }, dates.lastOrNull() ?: to,
            if (dates.size < 3) null else median(dates.zipWithNext { a, b -> Dates.daysBetween(a, b).toInt() }),
            usual(list.map { weekdayOf(it.date) }, statWeekdays),
            usual(list.filter { !it.felt.untimed }.map(::blockOf), timeBlocks),
        )
    }.sortedByDescending { it.count }

    val timed = all.filter { !it.felt.untimed }
    val people = all.flatMap { it.felt.personIds }.distinct().map { id ->
        val list = all.filter { id in it.felt.personIds }
        PersonFeeling(id, list.size, list.map { it.tone }.average(), list.groupingBy { it.id }.eachCount().maxBy { it.value }.key)
    }.sortedByDescending { it.count }

    // What tends to be logged next on the same day.
    val pairs = linkedMapOf<Pair<String, String>, Int>()
    var lows = 0
    var recovered = 0
    all.forEachIndexed { i, p ->
        val next = all.getOrNull(i + 1) ?: return@forEachIndexed
        if (next.date == p.date && next.id != p.id) pairs[p.id to next.id] = (pairs[p.id to next.id] ?: 0) + 1
        // Whether the next thing logged, within a day, was a good one.
        if (p.tone < 0 && Dates.daysBetween(p.date, next.date).toInt() <= 1) {
            lows++
            if (next.tone > 0) recovered++
        }
    }
    val (unit, buckets) = overTime(all, from, to)

    return FeelingStats(
        total = all.size,
        previousTotal = before.size,
        average = average,
        previousAverage = before.takeIf { it.isNotEmpty() }?.map { it.tone }?.average(),
        daysLogged = days.size,
        days = Dates.daysBetween(from, to).toInt() + 1,
        perDay = if (days.isEmpty()) 0.0 else all.size.toDouble() / days.size,
        positive = share { it > 0 },
        neutral = share { it == 0 },
        negative = share { it < 0 },
        swing = swing,
        streak = streak,
        best = ranked.firstOrNull()?.takeIf { days.size > 1 },
        worst = ranked.lastOrNull()?.takeIf { days.size > 1 },
        unit = unit,
        buckets = buckets,
        types = types,
        weekdays = statWeekdays.mapIndexed { i, label -> summary(label, all.filter { weekdayOf(it.date) == i }) },
        times = timeBlocks.mapIndexed { i, label -> summary(label, timed.filter { blockOf(it) == i }) },
        untimed = all.size - timed.size,
        moments = listOf("start" to "Start of the day", "day" to "During the day", "end" to "End of the day")
            .map { (moment, label) -> summary(label, all.filter { it.felt.moment == moment }) },
        heat = statWeekdays.indices.map { day -> timeBlocks.indices.map { b -> timed.count { weekdayOf(it.date) == day && blockOf(it) == b } } },
        about = listOf(
            summary("About someone", all.filter { it.felt.personIds.isNotEmpty() }),
            summary("About an event or interaction", all.filter { it.felt.eventIds.size + it.felt.interactionIds.size > 0 }),
            summary("On its own", all.filter { it.felt.personIds.size + it.felt.eventIds.size + it.felt.interactionIds.size == 0 }),
        ),
        people = people,
        follows = pairs.entries.filter { it.value > 1 }.sortedByDescending { it.value }.take(6).map { Follows(it.key.first, it.key.second, it.value) },
        recovery = if (lows >= 3) lows to recovered.toDouble() / lows else null,
    )
}
