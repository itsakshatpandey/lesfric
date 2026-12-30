package dev.lesfric.feature.reflect.day

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.sin

// Where everything goes on the week's graph, and the week as it stood on a day.
// Keep in step with the web's plan/layout.ts and review.ts.

internal const val NODE_W = 164f
internal const val NODE_H = 60f
private const val GAP_X = 20f
private const val LEVEL = 100f
private const val TREE_GAP = 84f

/** A goal on the graph. [x] and [y] are its centre, and [path] runs from its root down to itself. */
internal class Placed(val goal: WeekChoice, val x: Float, val y: Float, val path: List<String>)

internal class TreeBox(val root: WeekChoice, val x: Float, val width: Float, val height: Float)

internal class Forest(val nodes: List<Placed>, val trees: List<TreeBox>, val width: Float, val height: Float)

/** Every tree laid out top down, side by side in one row, a parent over the middle of its children. */
internal fun layoutForest(goals: List<WeekChoice>): Forest {
    val known = goals.map { it.id }.toSet()
    val below = goals.groupBy { g -> g.parentId?.takeIf { it in known } }
    val nodes = mutableListOf<Placed>()
    val trees = mutableListOf<TreeBox>()
    var left = 0f
    for (root in below[null].orEmpty()) {
        var leaf = left
        var deepest = 0f
        fun place(goal: WeekChoice, path: List<String>): Float {
            val own = path + goal.id
            val y = (own.size - 1) * LEVEL + NODE_H / 2
            deepest = max(deepest, y + NODE_H / 2)
            val children = below[goal.id].orEmpty()
            val x = if (children.isEmpty()) {
                (leaf + NODE_W / 2).also { leaf += NODE_W + GAP_X }
            } else {
                val xs = children.map { place(it, own) }
                (xs.first() + xs.last()) / 2
            }
            nodes += Placed(goal, x, y, own)
            return x
        }
        place(root, emptyList())
        val width = leaf - GAP_X - left
        trees += TreeBox(root, left, width, deepest)
        left += width + TREE_GAP
    }
    return Forest(nodes, trees, max(0f, left - TREE_GAP), trees.maxOfOrNull { it.height } ?: 0f)
}

/** A person around you; [x] and [y] are from the middle, where you are. */
internal class Star(val person: WeekPerson, val x: Float, val y: Float)

internal class Orbit(val rx: Float, val ry: Float)

/** Points spread evenly along an ellipse, the first [skip] of a step past the top. */
private fun around(ring: Orbit, count: Int, skip: Float): List<Pair<Float, Float>> {
    val fine = 360
    fun at(i: Int): Pair<Float, Float> {
        val a = i.toDouble() / fine * PI * 2 - PI / 2
        return (cos(a) * ring.rx).toFloat() to (sin(a) * ring.ry).toFloat()
    }
    val lengths = FloatArray(fine + 1)
    for (i in 1..fine) {
        val (px, py) = at(i - 1)
        val (qx, qy) = at(i)
        lengths[i] = lengths[i - 1] + hypot(qx - px, qy - py)
    }
    return List(count) { k ->
        val want = lengths[fine] * (k + skip) / count
        at(lengths.indexOfFirst { it >= want })
    }
}

/**
 * The people around you, nearest first, on up to two flat rings. On each, those who worked on a
 * goal with you take the places facing the goals below.
 */
internal fun layoutOrbit(people: List<WeekPerson>, shown: Set<String>): Pair<List<Star>, List<Orbit>> {
    val inner = if (people.size <= 9) people.size else 8
    val outer = people.size - inner
    val rings = buildList {
        if (inner > 0) add(Orbit(235f, 84f))
        if (outer > 0) add(Orbit(max(330f, outer * 37f), 156f))
    }
    val stars = rings.flatMapIndexed { i, ring ->
        val group = if (i == 0) people.take(inner) else people.drop(inner)
        val (linked, rest) = group.partition { p -> p.goalIds.any { it in shown } }
        var places = around(ring, group.size, if (i == 0) 0.5f else 0f)
        if (linked.isNotEmpty()) places = places.sortedByDescending { it.second }
        (linked + rest).mapIndexed { k, person -> Star(person, places[k].first, places[k].second) }
    }
    return stars to rings
}

/**
 * The links that carry current: where picks share a tree, the ways from each up to the goal they
 * have in common. A link is named after its lower end.
 */
internal fun chargedLinks(nodes: List<Placed>, picked: Set<String>): Set<String> =
    nodes.filter { it.goal.id in picked }.groupBy { it.path.first() }.values.flatMap { list ->
        if (list.size < 2) return@flatMap emptyList()
        val paths = list.map { it.path }
        var shared = 0
        while (shared < paths[0].size && paths.all { it.getOrNull(shared) == paths[0][shared] }) shared++
        paths.flatMap { it.drop(shared) }
    }.toSet()

/** The picked goals above and below this one, which keep it from being picked. */
internal fun inTheWay(week: WeekReview, goalId: String): Pair<List<WeekTarget>, List<WeekTarget>> {
    val parent = week.goals.associate { it.id to it.parentId }
    fun isAbove(top: String, id: String): Boolean = generateSequence(parent[id]) { parent[it] }.any { it == top }
    val goals = picksOf(week).filter { it.kind == "goal" }
    return goals.filter { isAbove(it.id, goalId) } to goals.filter { isAbove(goalId, it.id) }
}

/** Not seen for much longer than usual. */
internal fun overdue(p: WeekPerson) = p.daysSince != null && p.usualGapDays != null && p.daysSince > p.usualGapDays * 1.5

/** The week as it stood at the end of one of its days, 1 to 7. */
internal fun asOf(week: WeekReview, day: Int): WeekReview {
    if (day >= 7) return week
    fun then(c: WeekChoice) = c.copy(focusedMinutes = c.byDay.take(day).sum())
    val goals = week.goals.map(::then)
    val categories = week.categories.map(::then)
    val focused = (goals + categories).associate { it.id to it.focusedMinutes }
    return week.copy(
        goals = goals,
        categories = categories,
        targets = week.targets.map { it.copy(focusedMinutes = focused[it.id] ?: 0) },
        people = week.people.map { p -> p.copy(seen = p.days.any { it <= day }) },
        total = week.total.copy(
            countedMinutes = minOf(week.total.countedMinutes, week.days.take(day).sumOf { it.planned }),
            unplannedMinutes = week.days.take(day).sumOf { it.unplanned },
        ),
    )
}

internal class DayStory(val goals: List<Pair<String, Int>>, val people: List<String>)

/** What one day of the week was: the goals it went to, and who was seen. */
internal fun dayStory(week: WeekReview, day: Int): DayStory {
    fun on(g: WeekChoice) = g.byDay.getOrElse(day - 1) { 0 }
    val busy = week.goals.filter { on(it) > 0 }
    // Only the goals the time was really on, not the ones above them.
    val parents = busy.map { it.parentId }.toSet()
    return DayStory(
        busy.filter { it.id !in parents }.sortedByDescending { on(it) }.map { it.name to on(it) },
        week.people.filter { day in it.days }.map { it.name },
    )
}
