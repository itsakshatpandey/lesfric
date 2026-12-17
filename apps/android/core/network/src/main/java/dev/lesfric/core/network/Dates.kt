package dev.lesfric.core.network

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

/** Date helpers shared by the features. Dates travel as `YYYY-MM-DD`. */
object Dates {
    fun today(timezone: String): String = LocalDate.now(ZoneId.of(timezone)).toString()

    fun addDays(date: String, n: Long): String = LocalDate.parse(date).plusDays(n).toString()

    fun daysBetween(from: String, to: String): Long = ChronoUnit.DAYS.between(LocalDate.parse(from), LocalDate.parse(to))

    /** "Apr 15", with the year when it isn't this year's. */
    fun short(date: String, today: String): String {
        val d = LocalDate.parse(date)
        val pattern = if (d.year == LocalDate.parse(today).year) "MMM d" else "MMM d, yyyy"
        return d.format(DateTimeFormatter.ofPattern(pattern, Locale.US))
    }

    /** "119d left", "due today", "3d late" */
    fun dueIn(date: String, today: String): String {
        val n = daysBetween(today, date)
        return when {
            n == 0L -> "due today"
            n > 0 -> "${n}d left"
            else -> "${-n}d late"
        }
    }

    fun ago(iso: String): String {
        val days = ChronoUnit.DAYS.between(Instant.parse(iso), Instant.now())
        return when {
            days < 1 -> "today"
            days == 1L -> "yesterday"
            else -> "$days days ago"
        }
    }
}
