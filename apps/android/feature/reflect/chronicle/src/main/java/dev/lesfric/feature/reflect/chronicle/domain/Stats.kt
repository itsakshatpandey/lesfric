package dev.lesfric.feature.reflect.chronicle.domain

import kotlin.math.roundToInt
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

internal val presets = listOf(
    "week" to "This week",
    "last-week" to "Last week",
    "month" to "This month",
    "last-month" to "Last month",
    "30" to "Last 30 days",
    "90" to "Last 90 days",
    "year" to "This year",
    "custom" to "Custom dates",
)

internal fun presetRange(preset: String, today: String): DateRange {
    val monday = mondayOf(today)
    val first = today.take(7) + "-01"
    return when (preset) {
        "week" -> DateRange(monday, today)
        "last-week" -> DateRange(Dates.addDays(monday, -7), Dates.addDays(monday, -1))
        "month" -> DateRange(first, today)
        "last-month" -> Dates.addDays(first, -1).let { DateRange(it.take(7) + "-01", it) }
        "90" -> DateRange(Dates.addDays(today, -89), today)
        "year" -> DateRange(today.take(4) + "-01-01", today)
        else -> DateRange(Dates.addDays(today, -29), today)
    }
}

internal fun Entry.timeWithin(date: String, zone: ZoneId, now: Long): Long {
    val from = maxOf(startMs(), dayStart(date, zone).toEpochMilli())
    val to = minOf(endMs(now), dayStart(Dates.addDays(date, 1), zone).toEpochMilli())
    return maxOf(0, to - from)
}

private fun Entry.inRange(range: DateRange, zone: ZoneId, now: Long): Long {
    val from = maxOf(startMs(), dayStart(range.from, zone).toEpochMilli())
    val to = minOf(endMs(now), dayStart(Dates.addDays(range.to, 1), zone).toEpochMilli())
    return maxOf(0, to - from)
}

/** (Time tracked − time distracted) ÷ time tracked, over the time where focus was measured. */
internal class Focus(val percent: Int, val measured: Long, val distracted: Long)

internal fun focusOf(entries: List<Entry>, dates: List<String>, zone: ZoneId, now: Long): Focus? {
    var measured = 0L
    var distracted = 0.0
    for (entry in entries) {
        val focus = entry.focus ?: continue
        val ms = dates.sumOf { entry.timeWithin(it, zone, now) }
        measured += ms
        distracted += ms * (100 - focus) / 100.0
    }
    if (measured == 0L) return null
    return Focus(((measured - distracted) / measured * 100).roundToInt(), measured, distracted.toLong())
}

internal class Totals(val total: Long, val perDay: Long, val daysTracked: Int, val entries: Int, val average: Long, val longest: Long)

internal fun totals(entries: List<Entry>, range: DateRange, zone: ZoneId, now: Long): Totals {
    val perDate = range.dates.map { d -> entries.sumOf { it.timeWithin(d, zone, now) } }
    val lengths = entries.map { it.inRange(range, zone, now) }.filter { it > 0 }
    val total = perDate.sum()
    return Totals(
        total, total / perDate.size, perDate.count { it > 0 }, lengths.size,
        if (lengths.isEmpty()) 0 else total / lengths.size, lengths.maxOrNull() ?: 0,
    )
}

internal class Bucket(val from: String, val unit: String, val parts: List<Pair<String?, Long>>) {
    val total = parts.sumOf { it.second }
}

/** Time over the range in days, weeks or months, split by category. */
internal fun buckets(entries: List<Entry>, range: DateRange, zone: ZoneId, now: Long): List<Bucket> {
    val unit = if (range.days <= 45) "day" else if (range.days <= 190) "week" else "month"
    fun key(d: String) = when (unit) {
        "day" -> d
        "week" -> mondayOf(d)
        else -> d.take(7) + "-01"
    }
    val map = LinkedHashMap<String, LinkedHashMap<String?, Long>>()
    for (d in range.dates) {
        val bucket = map.getOrPut(key(d)) { LinkedHashMap() }
        for (e in entries) {
            val ms = e.timeWithin(d, zone, now)
            if (ms > 0) bucket[e.categoryId] = (bucket[e.categoryId] ?: 0) + ms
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
): List<Group> = entries
    .filter { it.inRange(range, zone, now) > 0 }
    .groupBy {
        when (by) {
            "category" -> it.categoryId.orEmpty()
            "goal" -> it.task?.goalId.orEmpty()
            "task" -> it.task?.id.orEmpty()
            else -> it.label().lowercase()
        }
    }
    .map { (key, members) ->
        val first = members.first()
        val name = when (by) {
            "category" -> categories.firstOrNull { it.id == key }?.name ?: "No category"
            "goal" -> first.task?.goalName?.ifEmpty { null } ?: "No goal"
            "task" -> first.task?.name ?: "No task"
            else -> first.label()
        }
        val sub = subGrouping[by]?.takeIf { nested }
        Group(
            name, key.takeIf { by == "category" },
            members.sumOf { it.inRange(range, zone, now) }, members.size,
            if (sub == null) emptyList() else breakdown(members, sub, categories, range, zone, now, false),
        )
    }
    .sortedByDescending { it.ms }

/** Time per weekday (Monday first) and hour of the day. */
internal fun heatmap(entries: List<Entry>, range: DateRange, zone: ZoneId, now: Long): Array<LongArray> {
    val grid = Array(7) { LongArray(24) }
    for (entry in entries) {
        var t = entry.startMs()
        val end = entry.endMs(now)
        while (t < end) {
            val at = Instant.ofEpochMilli(t).atZone(zone)
            val next = at.truncatedTo(ChronoUnit.HOURS).plusHours(1).toInstant().toEpochMilli()
            val until = minOf(end, next)
            val date = at.toLocalDate().toString()
            if (date >= range.from && date <= range.to) grid[at.dayOfWeek.value - 1][at.hour] += until - t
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
    val rows = entries.sortedBy { it.startMs() }.map { e ->
        listOf(
            stamp(e.start),
            e.end?.let(::stamp).orEmpty(),
            e.end?.let { ((Instant.parse(it).toEpochMilli() - e.startMs()) / 60_000).toString() }.orEmpty(),
            e.title.orEmpty(), e.task?.name.orEmpty(), e.task?.goalName.orEmpty(),
            categories.firstOrNull { it.id == e.categoryId }?.name.orEmpty(), e.description.orEmpty(),
        )
    }
    val head = listOf("Start", "End", "Minutes", "Description", "Task", "Goal", "Category", "Notes")
    return (listOf(head) + rows).joinToString("\r\n") { row -> row.joinToString(",", transform = ::csvCell) }
}
