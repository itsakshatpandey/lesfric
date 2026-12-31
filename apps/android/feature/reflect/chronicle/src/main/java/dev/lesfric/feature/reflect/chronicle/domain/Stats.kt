package dev.lesfric.feature.reflect.chronicle.domain

import kotlin.math.roundToInt
import kotlin.math.roundToLong
import dev.lesfric.feature.reflect.chronicle.data.shares
import dev.lesfric.core.network.Dates
import dev.lesfric.feature.reflect.chronicle.data.Category
import dev.lesfric.feature.reflect.chronicle.data.Entry
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import java.time.temporal.TemporalAdjusters

internal data class DateRange(val from: String, val to: String) {
    val days: Int get() = Dates.daysBetween(from, to).toInt() + 1
    val dates: List<String> get() = (0 until days).map { Dates.addDays(from, it.toLong()) }
    /** The same number of days, ending the day before this range starts. */
    fun previous() = DateRange(Dates.addDays(from, -days.toLong()), Dates.addDays(from, -1))
}

internal fun mondayOf(date: String): String =
    LocalDate.parse(date).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toString()

/** Where each day of the range begins, and where the last one ends. */
private fun dayBounds(range: DateRange, zone: ZoneId): LongArray {
    val first = LocalDate.parse(range.from)
    return LongArray(range.days + 1) { first.plusDays(it.toLong()).atStartOfDay(zone).toInstant().toEpochMilli() }
}

private fun Entry.within(bounds: LongArray, now: Long): Long =
    (maxOf(0, minOf(endMs(now), bounds.last()) - maxOf(startMs(), bounds.first())) * weight).roundToLong()

/**
 * Calls [each] with every day the entry has time on. It visits only those days: going through
 * every entry for every day of a year is what used to freeze the app.
 */
private inline fun Entry.eachDay(bounds: LongArray, now: Long, each: (day: Int, ms: Long) -> Unit) {
    val from = maxOf(startMs(), bounds.first())
    val to = minOf(endMs(now), bounds.last())
    if (to <= from) return
    val found = bounds.binarySearch(from)
    var day = if (found >= 0) found else -found - 2
    while (bounds[day] < to) {
        each(day, ((minOf(to, bounds[day + 1]) - maxOf(from, bounds[day])) * weight).roundToLong())
        day++
    }
}

/** (Time tracked − time distracted) ÷ time tracked, over the time where focus was measured. */
internal class Focus(val percent: Int, val measured: Long, val distracted: Long)

/** The parts of [entries] that count in focus figures: none in a category left out of them. */
internal fun inFocus(entries: List<Entry>, categories: List<Category>): List<Entry> {
    val out = categories.filter { it.leisure }.map { it.id }.toSet()
    return entries.flatMap { it.shares() }.filterNot { it.categoryId in out }
}

internal fun focusOf(entries: List<Entry>, range: DateRange, zone: ZoneId, now: Long): Focus? {
    val bounds = dayBounds(range, zone)
    var measured = 0L
    var distracted = 0.0
    for (entry in entries) {
        val focus = entry.focus ?: continue
        val ms = entry.within(bounds, now)
        measured += ms
        distracted += ms * (100 - focus) / 100.0
    }
    if (measured == 0L) return null
    return Focus(((measured - distracted) / measured * 100).roundToInt(), measured, distracted.toLong())
}

internal class Totals(val total: Long, val perDay: Long, val daysTracked: Int, val entries: Int, val average: Long, val longest: Long)

internal fun totals(entries: List<Entry>, range: DateRange, zone: ZoneId, now: Long): Totals {
    val bounds = dayBounds(range, zone)
    val perDate = LongArray(range.days)
    // By entry: one split between tasks may arrive as several parts.
    val lengths = HashMap<String, Long>()
    for (entry in entries) {
        entry.eachDay(bounds, now) { day, ms ->
            perDate[day] += ms
            lengths.merge(entry.id, ms, Long::plus)
        }
    }
    val count = lengths.values.count { it > 0 }
    val longest = lengths.values.maxOrNull() ?: 0L
    val total = perDate.sum()
    return Totals(total, total / perDate.size, perDate.count { it > 0 }, count, if (count == 0) 0 else total / count, longest)
}

internal class Bucket(val from: String, val unit: String, val parts: List<Pair<String?, Long>>) {
    val total = parts.sumOf { it.second }
}

/** Time over the range in days, weeks, months or years, split by category. */
internal fun buckets(entries: List<Entry>, range: DateRange, zone: ZoneId, now: Long): List<Bucket> {
    val unit = when {
        range.days <= 45 -> "day"
        range.days <= 190 -> "week"
        range.days <= 1100 -> "month"
        else -> "year"
    }
    fun key(d: String) = when (unit) {
        "day" -> d
        "week" -> mondayOf(d)
        "month" -> d.take(7) + "-01"
        else -> d.take(4) + "-01-01"
    }
    val keys = range.dates.map(::key)
    val map = LinkedHashMap<String, LinkedHashMap<String?, Long>>()
    for (k in keys) map.getOrPut(k) { LinkedHashMap() }
    val bounds = dayBounds(range, zone)
    for (e in entries.flatMap { it.shares() }) {
        e.eachDay(bounds, now) { day, ms ->
            val bucket = map.getValue(keys[day])
            bucket[e.categoryId] = (bucket[e.categoryId] ?: 0) + ms
        }
    }
    return map.map { (from, parts) -> Bucket(from, unit, parts.toList()) }
}

internal val groupings = listOf("category" to "Category", "goal" to "Goal", "task" to "Task", "description" to "Description")

internal class Group(val name: String, val categoryId: String?, val ms: Long, val entries: Int, val children: List<Group>)

private val subGrouping = mapOf("category" to "goal", "goal" to "task", "task" to "description")

/** Time grouped by one dimension, biggest first, each group split by the next one down. */
internal fun breakdown(
    entries: List<Entry>,
    by: String,
    categories: List<Category>,
    range: DateRange,
    zone: ZoneId,
    now: Long,
    nested: Boolean = true,
): List<Group> {
    val bounds = dayBounds(range, zone)
    return grouped(entries.flatMap { it.shares() }.map { it to it.within(bounds, now) }.filter { it.second > 0 }, by, categories, nested)
}

private fun grouped(entries: List<Pair<Entry, Long>>, by: String, categories: List<Category>, nested: Boolean): List<Group> = entries
    .groupBy { (it, _) ->
        when (by) {
            "category" -> it.categoryId.orEmpty()
            "goal" -> it.task?.goalId.orEmpty()
            "task" -> it.task?.id.orEmpty()
            else -> it.label().lowercase()
        }
    }
    .map { (key, members) ->
        val first = members.first().first
        val name = when (by) {
            "category" -> categories.firstOrNull { it.id == key }?.name ?: "No category"
            "goal" -> first.task?.goalName?.ifEmpty { null } ?: "No goal"
            "task" -> first.task?.name ?: "No task"
            else -> first.label()
        }
        val sub = subGrouping[by]?.takeIf { nested }
        Group(
            name, key.takeIf { by == "category" },
            members.sumOf { it.second }, members.distinctBy { it.first.id }.size,
            if (sub == null) emptyList() else grouped(members, sub, categories, false),
        )
    }
    .sortedByDescending { it.ms }

/** Time per weekday (Monday first) and hour of the day. */
internal fun heatmap(entries: List<Entry>, range: DateRange, zone: ZoneId, now: Long): Array<LongArray> {
    val grid = Array(7) { LongArray(24) }
    val first = LocalDate.parse(range.from)
    val last = LocalDate.parse(range.to)
    for (entry in entries) {
        var t = entry.startMs()
        val end = entry.endMs(now)
        while (t < end) {
            val at = Instant.ofEpochMilli(t).atZone(zone)
            val next = at.truncatedTo(ChronoUnit.HOURS).plusHours(1).toInstant().toEpochMilli()
            val until = minOf(end, next)
            val date = at.toLocalDate()
            if (date >= first && date <= last) grid[at.dayOfWeek.value - 1][at.hour] += ((until - t) * entry.weight).roundToLong()
            t = until
        }
    }
    return grid
}

private fun csvCell(value: String): String {
    // A leading =, +, - or @ would be run as a formula by spreadsheet apps.
    val safe = if (value.firstOrNull() in listOf('=', '+', '-', '@', '\t', '\r')) "'$value" else value
    return if (safe.any { it in ",\"\n\r" }) "\"" + safe.replace("\"", "\"\"") + "\"" else safe
}

internal fun toCsv(entries: List<Entry>, categories: List<Category>, zone: ZoneId): String {
    fun stamp(iso: String) = Instant.parse(iso).let { "${dateOf(it, zone)} ${clock(minutesOf(it, zone))}" }
    // An entry filtered to some of its tasks arrives as several parts: one row for them.
    val rows = entries.groupBy { it.id }.values.sortedBy { it.first().startMs() }.map { parts ->
        val e = parts.first()
        val weight = parts.sumOf { it.weight }
        val tasks = parts.flatMap { it.tasks }
        listOf(
            stamp(e.start),
            e.end?.let(::stamp).orEmpty(),
            e.end?.let { ((Instant.parse(it).toEpochMilli() - e.startMs()) * weight / 60_000).toLong().toString() }.orEmpty(),
            e.title.orEmpty(),
            tasks.joinToString("; ") { it.name },
            tasks.filter { it.goalId != null }.map { it.goalName }.distinct().joinToString(", "),
            categories.firstOrNull { it.id == e.categoryId }?.name.orEmpty(), e.description.orEmpty(),
        )
    }
    val head = listOf("Start", "End", "Minutes", "Description", "Task", "Goal", "Category", "Notes")
    return (listOf(head) + rows).joinToString("\r\n") { row -> row.joinToString(",", transform = ::csvCell) }
}
