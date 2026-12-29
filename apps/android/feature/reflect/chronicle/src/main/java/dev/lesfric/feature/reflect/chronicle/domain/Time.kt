package dev.lesfric.feature.reflect.chronicle.domain

import dev.lesfric.feature.reflect.chronicle.data.Entry
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import kotlin.math.roundToLong

/** "45m", "2h", "3h 05m" */
internal fun duration(ms: Long): String {
    val total = (ms.coerceAtLeast(0) / 60_000.0).roundToLong()
    val h = total / 60
    val m = total % 60
    return when {
        h == 0L -> "${m}m"
        m == 0L -> "${h}h"
        else -> "${h}h ${m.toString().padStart(2, '0')}m"
    }
}

/** "0:07:09" */
internal fun elapsed(ms: Long): String {
    val s = ms.coerceAtLeast(0) / 1000
    return "${s / 3600}:${(s / 60 % 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}"
}

/** Minutes past midnight as "HH:MM". */
internal fun clock(minutes: Int): String =
    "${(minutes / 60 % 24).toString().padStart(2, '0')}:${(minutes % 60).toString().padStart(2, '0')}"

private val clockPattern = Regex("""^\s*(\d{1,2})(?:[:. ]?(\d{2}))?\s*(am|pm)?\s*$""", RegexOption.IGNORE_CASE)

/** Reads "9", "930", "9:30", "21.15" or "9:30 pm" as minutes past midnight. */
internal fun parseClock(text: String): Int? {
    val match = clockPattern.matchEntire(text) ?: return null
    var h = match.groupValues[1].toInt()
    val m = match.groupValues[2].ifEmpty { "0" }.toInt()
    val half = match.groupValues[3].lowercase()
    if (half.isNotEmpty()) {
        if (h !in 1..12) return null
        h = h % 12 + if (half == "pm") 12 else 0
    }
    return if (h < 24 && m < 60) h * 60 + m else null
}

internal fun instantAt(date: String, minutes: Int, zone: ZoneId): Instant =
    LocalDate.parse(date).atTime(LocalTime.of(minutes / 60, minutes % 60)).atZone(zone).toInstant()

internal fun dateOf(instant: Instant, zone: ZoneId): String = instant.atZone(zone).toLocalDate().toString()

internal fun minutesOf(instant: Instant, zone: ZoneId): Int =
    instant.atZone(zone).toLocalTime().let { it.hour * 60 + it.minute }

internal fun dayStart(date: String, zone: ZoneId): Instant = LocalDate.parse(date).atStartOfDay(zone).toInstant()

internal fun Entry.label(): String = title ?: tasks.joinToString(", ") { it.name }.ifEmpty { "No description" }

/** The goals of the entry's tasks, each named once. */
internal fun Entry.goalNames(): String = tasks.filter { it.goalId != null }.map { it.goalName }.distinct().joinToString(", ")

/** The category chosen on the entry itself, for the tasks that don't bring one. */
internal fun Entry.ownCategory(): String? =
    if (tasks.isEmpty()) categoryId else tasks.firstOrNull { it.goalId == null && it.categoryId == null }?.shareCategoryId

/** Running for over a day, which the server wants to be told the end of. */
internal fun Entry.isStale(): Boolean = end == null && System.currentTimeMillis() - startMs() > 24 * 3_600_000L

internal fun Entry.startMs(): Long = Instant.parse(start).toEpochMilli()

internal fun Entry.endMs(now: Long): Long = end?.let { Instant.parse(it).toEpochMilli() } ?: now

internal class Placed(val entry: Entry, val start: Long, val end: Long, val col: Int, var cols: Int)

/**
 * How far down a block is drawn. Very short ones are stretched to [min] so they can be tapped,
 * but never into the next entry, which would look like an overlap.
 */
internal fun drawnEnd(block: Placed, all: List<Placed>, min: Long): Long {
    val next = all.filter { it !== block && it.start >= block.end }.minOfOrNull { it.start } ?: Long.MAX_VALUE
    return maxOf(block.end, minOf(block.start + min, next))
}

/**
 * Lays out the part of each entry that falls in [from, to). Blocks that share time go
 * side by side: each gets a column and the number of columns its group needs.
 */
internal fun placeDay(entries: List<Entry>, from: Long, to: Long, now: Long): List<Placed> {
    val sorted = entries
        .map { Triple(it, maxOf(it.startMs(), from), minOf(it.endMs(now), to)) }
        .filter { it.third > it.second || (it.first.end == null && it.second in from until to) }
        .sortedWith(compareBy({ it.second }, { -it.third }))
    val out = mutableListOf<Placed>()
    var group = mutableListOf<Placed>()
    var ends = mutableListOf<Long>()
    var groupEnd = Long.MIN_VALUE
    fun close() {
        group.forEach { it.cols = ends.size }
        out += group
        group = mutableListOf()
        ends = mutableListOf()
    }
    for ((entry, start, end) in sorted) {
        if (start >= groupEnd) close()
        var col = ends.indexOfFirst { it <= start }
        if (col == -1) {
            ends += end
            col = ends.lastIndex
        } else {
            ends[col] = end
        }
        group += Placed(entry, start, end, col, 1)
        groupEnd = maxOf(groupEnd, end)
    }
    close()
    return out
}
