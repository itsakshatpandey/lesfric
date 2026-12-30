package dev.lesfric.core.network

import java.time.DayOfWeek
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.TemporalAdjusters
import java.util.Locale

/** Dates from `from` to `to`, both included. */
data class Span(val from: String, val to: String)

/**
 * A calendar week (Monday first), month or year, `offset` periods from the current one (0, -1…),
 * or "all time" and "custom", which have no fixed ends.
 */
data class Period(val unit: String = "week", val offset: Int = 0) {
    val steps: Boolean get() = unit == "week" || unit == "month" || unit == "year"

    /** The period as the statistics endpoints name it. */
    val api: String get() = if (steps) unit else if (unit == RECENT) "new" else "all"

    private fun whole(today: String, at: Int): Span? {
        val day = LocalDate.parse(today)
        val (from, to) = when (unit) {
            "week" -> day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).plusWeeks(at.toLong())
                .let { it to it.plusDays(6) }
            "month" -> day.withDayOfMonth(1).plusMonths(at.toLong()).let { it to it.plusMonths(1).minusDays(1) }
            "year" -> day.withDayOfYear(1).plusYears(at.toLong()).let { it to it.plusYears(1).minusDays(1) }
            else -> return null
        }
        return Span(from.toString(), to.toString())
    }

    /** The dates of the period, stopping at today. */
    fun span(today: String): Span? = whole(today, offset)?.let { Span(it.from, minOf(it.to, today)) }

    /** The period before, cut to as many days while the current one is still under way. */
    fun previous(today: String): Span? {
        val now = span(today) ?: return null
        val before = whole(today, offset - 1) ?: return null
        if (offset < 0) return before
        val same = Dates.addDays(before.from, Dates.daysBetween(now.from, now.to))
        return Span(before.from, minOf(same, before.to))
    }

    fun label(today: String): String {
        if (unit == RECENT) return "${Dates.short(RECENT_FROM, today)} – ${Dates.short(today, today)}"
        val span = whole(today, offset) ?: return if (unit == "custom") "Custom dates" else "Everything"
        if (unit == "month") return LocalDate.parse(span.from).format(DateTimeFormatter.ofPattern("MMMM yyyy", Locale.US))
        if (unit == "year") return span.from.take(4)
        val dates = "${Dates.short(span.from, today)} – ${Dates.short(span.to, today)}"
        return when (offset) {
            0 -> "This week, $dates"
            -1 -> "Last week, $dates"
            else -> dates
        }
    }
}

/** The week starting on [monday], as a period counted from the one [today] is in. */
fun weekPeriod(monday: String, today: String): Period {
    val current = LocalDate.parse(today).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
    return Period("week", Dates.daysBetween(current.toString(), monday).toInt() / 7)
}

/** Leaves out what was brought over from other apps. */
const val RECENT = "after December 2026"
const val RECENT_FROM = "2026-12-01"

/** Far enough back to mean "everything" where an endpoint wants a start date. */
const val FIRST_DATE = "2000-01-01"
