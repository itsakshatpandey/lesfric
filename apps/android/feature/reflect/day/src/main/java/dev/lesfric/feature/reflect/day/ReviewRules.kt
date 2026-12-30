package dev.lesfric.feature.reflect.day

import kotlinx.serialization.Serializable
import java.time.Instant
import kotlin.math.roundToInt

// The week against its aims, and if-then plans. Keep in step with the web's review.ts.

@Serializable
internal data class TargetChange(val at: String, val kind: String, val fromMinutes: Int? = null, val toMinutes: Int? = null, val doneMinutes: Int = 0)

@Serializable
internal data class TargetLine(val text: String, val done: Boolean = false)

@Serializable
internal data class WeekTarget(
    /** "goal", "category", "person" or "people". */
    val kind: String,
    val id: String,
    val name: String,
    /** Zero for a person. */
    val minutes: Int,
    val firstMinutes: Int,
    val lines: List<TargetLine> = emptyList(),
    val main: Boolean = false,
    val dropped: Boolean = false,
    val trackedMinutes: Int,
    val focusedMinutes: Int,
    val shortWeeks: Int = 0,
    val changes: List<TargetChange> = emptyList(),
)

@Serializable
internal data class WeekTotal(val targetMinutes: Int, val countedMinutes: Int, val trackedMinutes: Int, val unplannedMinutes: Int = 0)

@Serializable
internal data class Offer(
    val kind: String,
    val id: String,
    val name: String,
    val targetMinutes: Int,
    val focusedMinutes: Int,
    val usualMinute: Int? = null,
    val taskId: String? = null,
    /** Tomorrow. */
    val date: String,
)

/** A goal or category that can be picked. */
@Serializable
internal data class WeekChoice(
    val id: String,
    val name: String,
    val parentId: String? = null,
    val categoryId: String? = null,
    /** The focused minutes on each day, Monday first. */
    val byDay: List<Int> = emptyList(),
    val usualMinutes: Int? = null,
    /** The open task last worked on under it, for starting a timer. */
    val task: TaskRef? = null,
    val trackedMinutes: Int = 0,
    val focusedMinutes: Int = 0,
    val suggestedMinutes: Int = 60,
    val blockedBy: String? = null,
)

@Serializable
internal data class WeekPerson(
    val id: String,
    val name: String,
    val seen: Boolean = false,
    val timesSeen: Int = 0,
    /** The days of the week they were seen on: 1 on Monday to 7 on Sunday. */
    val days: List<Int> = emptyList(),
    /** Goals worked on with them in the week. */
    val goalIds: List<String> = emptyList(),
    val minutes: Int = 0,
    val daysSince: Int? = null,
    val usualGapDays: Int? = null,
)

@Serializable
internal data class TaskRef(val id: String, val name: String)

@Serializable
internal data class DayTotal(val planned: Int, val unplanned: Int)

@Serializable
internal data class PeopleTime(val minutes: Int = 0, val usualMinutes: Int? = null)

@Serializable
internal data class PreviousTarget(val kind: String, val id: String, val name: String, val minutes: Int? = null, val lines: List<TargetLine> = emptyList())

@Serializable
internal data class Written(val categoryId: String, val text: String)

@Serializable
internal data class LastWeek(val week: String, val pending: Boolean)

@Serializable
internal data class WeekReview(
    val week: String,
    val day: Int,
    val targets: List<WeekTarget>,
    val total: WeekTotal,
    val goals: List<WeekChoice>,
    val categories: List<WeekChoice>,
    val people: List<WeekPerson>,
    val totalMinutes: Int,
    val usualMinutes: Int? = null,
    val usualShare: Int? = null,
    val previous: List<PreviousTarget>,
    val written: List<Written> = emptyList(),
    val writtenBefore: List<Written> = emptyList(),
    val days: List<DayTotal> = emptyList(),
    val peopleTime: PeopleTime = PeopleTime(),
    val offers: List<Offer>,
    val last: LastWeek,
)

@Serializable
internal data class IfThen(
    val id: String,
    val label: String,
    val taskId: String? = null,
    val goalId: String? = null,
    /** "time" or "after". */
    val trigger: String,
    val minute: Int? = null,
    /** 1 is Monday. */
    val days: List<Int> = emptyList(),
    val afterCategoryId: String? = null,
    val active: Boolean = true,
    /** The last day it reminds on. Null goes on for good. */
    val until: String? = null,
)

/** The part of a total that was reached, in percent. */
internal fun percent(done: Int, target: Int): Int = if (target > 0) (done * 100.0 / target).roundToInt() else 0

/** The picks still in the week, the main one first. */
internal fun picksOf(week: WeekReview): List<WeekTarget> = week.targets.filter { !it.dropped }.sortedByDescending { it.main }

/** What was typed, a line each. A line that was ticked stays ticked. */
internal fun linesOf(text: String, before: List<TargetLine>): List<TargetLine> =
    text.lines().map { it.trim().take(200) }.filter { it.isNotEmpty() }.take(20)
        .map { line -> TargetLine(line, before.any { it.text == line && it.done }) }

/** "2" or "1.5" */
internal fun number(h: Double) = if (h == h.roundToInt().toDouble()) "${h.roundToInt()}" else "$h"

/** What one day did to a target. */
private fun shift(c: TargetChange): String {
    val to = c.toMinutes?.let { hoursText(it) }
    return when (c.kind) {
        "removed" -> "dropped"
        "added" -> to?.let { "set to $it" } ?: "picked"
        else -> "${hoursText(c.fromMinutes ?: 0)} → ${to.orEmpty()}"
    }
}

/** How a target got to where it is, a line for each day that moved it. */
internal fun changeLines(target: WeekTarget, dayOf: (String) -> String): List<String> = target.changes.map { c ->
    val done = if (c.kind == "added") "" else ", ${hoursText(c.doneMinutes)} done"
    "${dayOf(c.at)}: ${shift(c)}$done"
}

/** The day the week was first planned. */
internal fun planDay(targets: List<WeekTarget>, dayOf: (String) -> String): String? =
    targets.flatMap { t -> t.changes.map { it.at } }.minOrNull()?.let(dayOf)

/** The week's targets a day at a time, the plan first: each day, then the name and what moved. */
internal fun changeLog(targets: List<WeekTarget>, dayOf: (String) -> String): List<Pair<String, List<Pair<String, String>>>> =
    targets.flatMap { target -> target.changes.map { target to it } }
        .sortedBy { it.second.at }
        .groupBy({ dayOf(it.second.at) }, { it.first.name to shift(it.second) })
        .toList()

private val dayNames = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")

internal fun clockOfMinute(minute: Int) = "%02d:%02d".format(minute / 60, minute % 60)

internal fun planWhen(plan: IfThen, category: (String) -> String): String {
    if (plan.trigger == "after") return "After ${category(plan.afterCategoryId.orEmpty())}"
    val days = if (plan.days.size == 7) "every day" else plan.days.sorted().joinToString { dayNames[it - 1] }
    return "At ${clockOfMinute(plan.minute ?: 0)}, $days"
}

internal class Compared(val taskId: String, val name: String, val planned: Int, val actual: Int)

private fun Entry.ms(now: Long) = (end?.let { Instant.parse(it).toEpochMilli() } ?: now) - Instant.parse(start).toEpochMilli()

/** Each task given a time on the calendar, next to the time actually tracked on it. */
internal fun plannedVsActual(blocks: List<Scheduled>, entries: List<Entry>, now: Long): List<Compared> {
    val timed = blocks.filter { it.start != null && it.end != null }
    return timed.groupBy { it.task.id }.map { (id, list) ->
        val actual = entries.flatMap { it.shares() }.filter { it.task?.id == id }.sumOf { it.ms(now) * it.weight }
        Compared(id, list.first().task.name, list.sumOf { it.end!! - it.start!! }, (actual / 60_000.0).roundToInt())
    }
}

internal class Estimate(val ratio: Double, val samples: Int)

/**
 * How long tasks take next to how long they were given: the typical ratio over past days that
 * had a time on the calendar and some tracked time. Null until there are five of them.
 */
internal fun estimateRatio(scheduled: List<Scheduled>, entries: List<Entry>, dateOf: (String) -> String, today: String): Estimate? {
    val tracked = mutableMapOf<String, Double>()
    for (e in entries.flatMap { it.shares() }) {
        val task = e.task ?: continue
        if (e.end == null) continue
        val key = "${dateOf(e.start)} ${task.id}"
        tracked[key] = (tracked[key] ?: 0.0) + e.ms(0) * e.weight / 60_000.0
    }
    val planned = mutableMapOf<String, Int>()
    for (s in scheduled) {
        if (s.date >= today || s.start == null || s.end == null) continue
        val key = "${s.date} ${s.task.id}"
        planned[key] = (planned[key] ?: 0) + (s.end - s.start)
    }
    val ratios = planned.mapNotNull { (key, minutes) -> tracked[key]?.takeIf { it > 0 }?.let { it / minutes } }.sorted()
    if (ratios.size < 5) return null
    val mid = ratios.size / 2
    val ratio = if (ratios.size % 2 == 1) ratios[mid] else (ratios[mid - 1] + ratios[mid]) / 2
    return Estimate(ratio, ratios.size)
}
