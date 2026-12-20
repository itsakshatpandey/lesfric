package dev.lesfric.feature.reflect.connect.domain

import dev.lesfric.feature.reflect.connect.data.Interaction
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.temporal.TemporalAdjusters
import kotlin.math.roundToLong

internal val mediums = listOf(
    "in_person" to "In person",
    "call" to "Call",
    "video_call" to "Video call",
    "text" to "Text",
    "other" to "Other",
)

/** "You reached out", "You and Rahul reached out". "me" in the list is the user. */
internal fun initiatedLabel(initiatedBy: List<String>, namesOf: (List<String>) -> List<String>): String? {
    val names = listOfNotNull("You".takeIf { "me" in initiatedBy }) + namesOf(initiatedBy - "me")
    return if (names.isEmpty()) null else "${nameList(names)} reached out"
}

/** [options] are the built-in [mediums] followed by the user's own. */
internal fun mediumLabel(medium: String?, options: List<Pair<String, String>>): String? =
    options.firstOrNull { it.first == medium }?.second

internal fun initials(name: String): String =
    name.split(Regex("""\s+""")).filter { it.isNotEmpty() }.take(2).joinToString("") { it.first().uppercase() }

/** "Rahul", "Rahul and Ananya", "Rahul, Ananya and 2 more" */
internal fun nameList(names: List<String>): String = when (names.size) {
    0 -> "Someone"
    1 -> names[0]
    2 -> names.joinToString(" and ")
    3 -> "${names[0]}, ${names[1]} and ${names[2]}"
    else -> "${names[0]}, ${names[1]} and ${names.size - 2} more"
}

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

internal fun minutesLabel(minutes: Double): String = duration((minutes * 60_000).toLong())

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

internal fun mondayOf(date: String): String =
    LocalDate.parse(date).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toString()

/** The local day an interaction belongs under in a list. */
internal fun Interaction.day(zone: ZoneId): String = date ?: start?.let { dateOf(Instant.parse(it), zone) } ?: ""

internal class Placed(val item: Interaction, val start: Long, val end: Long, val col: Int, var cols: Int)

/**
 * Lays out the part of each timed interaction that falls in [from, to). Blocks that share
 * time go side by side: each gets a column and the number of columns its group needs.
 */
internal fun placeDay(items: List<Interaction>, from: Long, to: Long, now: Long): List<Placed> {
    val sorted = items
        .mapNotNull { item ->
            val start = item.start?.let { Instant.parse(it).toEpochMilli() } ?: return@mapNotNull null
            val end = item.end?.let { Instant.parse(it).toEpochMilli() } ?: now
            Triple(item, maxOf(start, from), minOf(end, to))
        }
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
    for ((item, start, end) in sorted) {
        if (start >= groupEnd) close()
        var col = ends.indexOfFirst { it <= start }
        if (col == -1) {
            ends += end
            col = ends.lastIndex
        } else {
            ends[col] = end
        }
        group += Placed(item, start, end, col, 1)
        groupEnd = maxOf(groupEnd, end)
    }
    close()
    return out
}
