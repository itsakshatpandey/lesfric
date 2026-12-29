package dev.lesfric.feature.reflect.day

import kotlinx.serialization.Serializable
import java.time.Instant
import kotlin.math.roundToInt

// The week against its aims, and if-then plans. Keep in step with the web's review.ts.

@Serializable
internal data class Aim(val text: String? = null, val hours: Double? = null, val mark: String? = null, val carried: Boolean = false)

@Serializable
internal data class GoalPace(
    val goalId: String,
    val name: String,
    val parentGoalId: String? = null,
    val status: String,
    val minutes: Int,
    val usualMinutes: Int? = null,
    val usualByNowMinutes: Int? = null,
    val aim: Aim? = null,
    val shortWeeks: Int = 0,
)

@Serializable
internal data class Decision(
    val id: String,
    val goalId: String? = null,
    val action: String,
    val text: String,
    val until: String? = null,
    val date: String,
    val verdict: String? = null,
    val beforeMinutes: Int? = null,
    val sinceMinutes: Int? = null,
)

@Serializable
internal data class WeekReview(
    val week: String,
    val goals: List<GoalPace>,
    val totalMinutes: Int,
    val usualMinutes: Int? = null,
    val decisions: List<Decision>,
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
)

private fun hours(h: Double) = hoursText((h * 60).roundToInt())

/** "2" or "1.5" */
internal fun number(h: Double) = if (h == h.roundToInt().toDouble()) "${h.roundToInt()}" else "$h"

/** "2h of 6h · usually 4h by now" */
internal fun paceLine(goal: GoalPace): String {
    val done = hoursText(goal.minutes)
    val first = goal.aim?.hours?.let { "$done of ${hours(it)}" } ?: "$done this week"
    return goal.usualByNowMinutes?.let { "$first · usually ${hoursText(it)} by now" } ?: first
}

/** How full the goal's bar is: against the aim, or a typical week. Null with neither. */
internal fun paceShare(goal: GoalPace): Float? {
    val target = goal.aim?.hours?.let { it * 60 } ?: goal.usualMinutes?.toDouble()
    return target?.takeIf { it > 0 }?.let { (goal.minutes / it).toFloat().coerceAtMost(1f) }
}

/** Goals worth a line: in play, and with an aim, time this week or a habit of getting some. */
internal fun inPlay(goals: List<GoalPace>) =
    goals.filter { it.status == "active" && (it.aim != null || it.minutes > 0 || (it.usualMinutes ?: 0) > 0) }

internal class PaceNode(val goal: GoalPace, val children: List<PaceNode>)

/**
 * The goals worth a line, under the goals they belong to. A goal in the middle of a chain is
 * left out when the goal above it, itself and its one goal below all got the same time: it says
 * nothing the two ends don't. One with an aim of its own stays.
 */
internal fun paceTree(goals: List<GoalPace>): List<PaceNode> {
    val byId = goals.associateBy { it.goalId }
    val shown = HashSet<String>()
    inPlay(goals).forEach { goal ->
        var g: GoalPace? = goal
        while (g != null && shown.add(g.goalId)) g = g.parentGoalId?.let(byId::get)
    }
    val below = goals.filter { it.goalId in shown }
        .groupBy { g -> g.parentGoalId?.takeIf { it in shown } }
    fun childrenOf(id: String?) = below[id].orEmpty().sortedByDescending { it.minutes }
    fun node(goal: GoalPace): PaceNode = PaceNode(
        goal,
        childrenOf(goal.goalId).map { child ->
            var next = child
            while (next.aim == null && next.minutes == goal.minutes) {
                val only = childrenOf(next.goalId).singleOrNull() ?: break
                if (only.minutes != next.minutes) break
                next = only
            }
            node(next)
        },
    )
    return childrenOf(null).map(::node)
}

/** A goal's part of all the time tracked in the week, in percent. */
internal fun weekShare(minutes: Int, totalMinutes: Int): Int =
    if (totalMinutes > 0) (minutes * 100.0 / totalMinutes).roundToInt() else 0

internal class Suggestion(val goal: GoalPace, val why: String, /** The smaller aim on offer, in hours. */ val lowerTo: Double?)

/** Goals that keep falling short: of their aim for two weeks or more. */
internal fun suggestions(goals: List<GoalPace>): List<Suggestion> = goals.mapNotNull { goal ->
    val aimed = goal.aim?.hours
    if (goal.status != "active" || goal.shortWeeks < 2 || aimed == null) return@mapNotNull null
    val usual = goal.usualMinutes?.let { it / 60.0 } ?: (aimed / 2)
    val lower = maxOf(0.5, (usual * 2).roundToInt() / 2.0)
    Suggestion(goal, "${goal.name} has been short ${goal.shortWeeks} weeks running", lower.takeIf { it < aimed })
}

/** Aimed minutes across the goals. Only goals with no aimed goal above them, so none count twice. */
internal fun aimedMinutes(goals: List<GoalPace>): Int {
    val byId = goals.associateBy { it.goalId }
    fun covered(goal: GoalPace): Boolean {
        var up = goal.parentGoalId
        var steps = 0
        while (up != null && steps++ < 1000) {
            if (byId[up]?.aim?.hours != null) return true
            up = byId[up]?.parentGoalId
        }
        return false
    }
    return goals.filter { it.status == "active" && !covered(it) }.sumOf { (it.aim?.hours ?: 0.0) * 60 }.roundToInt()
}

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
