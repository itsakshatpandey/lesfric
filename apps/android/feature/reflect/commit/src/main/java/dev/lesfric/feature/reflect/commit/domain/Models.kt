package dev.lesfric.feature.reflect.commit.domain

import kotlinx.serialization.Serializable

@Serializable
data class Ref(val id: String, val name: String)

@Serializable
data class Goal(
    val id: String,
    val name: String,
    val description: String? = null,
    val isRoot: Boolean,
    val isFocused: Boolean = false,
    val parentGoalId: String? = null,
    val categoryId: String? = null,
    val deadline: String? = null,
    val status: String,
    val autoPauseMode: String,
    val autoPauseAfterDays: Int? = null,
    val effectiveDeadline: String? = null,
    val deadlineInheritedFrom: Ref? = null,
    val isOverdue: Boolean,
    val path: List<Ref> = emptyList(),
    val lastActivityAt: String? = null,
    val effectiveAutoPause: AutoPause? = null,
)

@Serializable
data class AutoPause(val enabled: Boolean, val afterDays: Int? = null, val inheritedFrom: Ref? = null)

@Serializable
data class Recurrence(val type: String, val daysOfWeek: List<Int>? = null, val everyNDays: Int? = null)

@Serializable
data class Task(
    val id: String,
    val goalId: String?,
    val goalName: String = "",
    /** Only for a task without a goal. */
    val categoryId: String? = null,
    val name: String,
    val description: String? = null,
    val kind: String,
    val status: String,
    val recurrence: Recurrence? = null,
    val startsOn: String? = null,
    val completionCount: Int = 0,
    val deadline: String? = null,
    val effectiveDeadline: String? = null,
    val isOverdue: Boolean = false,
    val isScheduledToday: Boolean? = null,
    val isDoneToday: Boolean? = null,
)

@Serializable
data class GoalTree(
    val id: String,
    val name: String,
    val description: String? = null,
    val isRoot: Boolean,
    val isFocused: Boolean = false,
    val parentGoalId: String? = null,
    val categoryId: String? = null,
    val deadline: String? = null,
    val status: String,
    val autoPauseMode: String,
    val autoPauseAfterDays: Int? = null,
    val effectiveDeadline: String? = null,
    val isOverdue: Boolean,
    val children: List<GoalTree> = emptyList(),
    val tasks: List<Task> = emptyList(),
) {
    fun asGoal() = Goal(id, name, description, isRoot, isFocused, parentGoalId, categoryId, deadline, status, autoPauseMode, autoPauseAfterDays, effectiveDeadline, null, isOverdue)

    fun find(goalId: String): GoalTree? =
        if (id == goalId) this else children.firstNotNullOfOrNull { it.find(goalId) }
}

data class TreeSummary(
    /** Goals below the root, not counting the root. */
    val subgoals: Int,
    /** All tasks in the root and below. */
    val taskIds: List<String>,
    /** One-off tasks that are completed, plus every time a recurring task was done. */
    val completed: Int,
) {
    val tasks get() = taskIds.size
}

fun summarise(root: GoalTree) = summariseAll(listOf(root))

/**
 * Totals over several trees. They may overlap, because a sub-goal shown on the dashboard is also
 * part of its parent's tree, so each task counts once.
 */
fun summariseAll(roots: List<GoalTree>): TreeSummary {
    var goals = -1
    val taskIds = mutableSetOf<String>()
    var completed = 0
    fun visit(node: GoalTree) {
        goals++
        for (task in node.tasks) {
            if (!taskIds.add(task.id)) continue
            if (task.kind == "recurring") completed += task.completionCount
            else if (task.status == "completed") completed++
        }
        node.children.forEach(::visit)
    }
    roots.forEach(::visit)
    return TreeSummary(goals, taskIds.toList(), completed)
}

data class TaskCounts(val open: Int, val overdue: Int)

/** Where the tasks of several trees stand. Trees may overlap, so each task counts once. */
fun taskCounts(roots: List<GoalTree>): TaskCounts {
    fun all(node: GoalTree): List<Task> = node.tasks + node.children.flatMap(::all)
    val open = roots.flatMap(::all).distinctBy { it.id }.filter { it.status != "completed" && it.status != "cancelled" }
    return TaskCounts(open.size, open.count { it.isOverdue })
}

data class Upcoming(val dueSoon: Int, val repeats: Int, val repeatsDone: Int)

/** Open tasks due by [until], and today's recurring tasks with how many are done. */
fun upcoming(roots: List<GoalTree>, until: String): Upcoming {
    fun all(node: GoalTree): List<Task> = node.tasks + node.children.flatMap(::all)
    val open = roots.flatMap(::all).distinctBy { it.id }.filter { it.status != "completed" && it.status != "cancelled" }
    val repeats = open.filter { it.kind == "recurring" && it.isScheduledToday == true }
    val dueSoon = open.count { task ->
        task.kind != "recurring" && !task.isOverdue && task.effectiveDeadline?.let { it <= until } == true
    }
    return Upcoming(dueSoon, repeats.size, repeats.count { it.isDoneToday == true })
}

/** "45m", "12h 05m" */
fun hours(minutes: Int): String {
    if (minutes < 60) return "${minutes}m"
    val m = minutes % 60
    return "${minutes / 60}h" + if (m > 0) " ${m.toString().padStart(2, '0')}m" else ""
}

fun plural(n: Int, one: String) = "$n ${if (n == 1) one else one + "s"}"

/**
 * A dashboard goal placed like a file in a folder. [rails] has one entry per level of nesting,
 * true where that level's line carries on below this row.
 */
data class GoalPlace(val goal: Goal, val rails: List<Boolean>)

/** Puts each goal under its nearest ancestor that is listed too, in folder order. */
fun nestGoals(goals: List<Goal>, trees: List<GoalTree>): List<GoalPlace> {
    val listed = goals.mapTo(mutableSetOf()) { it.id }
    val parents = mutableMapOf<String, String>()
    fun visit(node: GoalTree, above: String?) {
        if (above != null && node.id in listed) parents[node.id] = above
        val next = if (node.id in listed) node.id else above
        node.children.forEach { visit(it, next) }
    }
    trees.forEach { visit(it, null) }
    val inside = goals.groupBy { parents[it.id] }
    val out = mutableListOf<GoalPlace>()
    fun place(goal: Goal, rails: List<Boolean>) {
        out += GoalPlace(goal, rails)
        val children = inside[goal.id].orEmpty()
        children.forEachIndexed { i, child -> place(child, rails + (i < children.lastIndex)) }
    }
    inside[null].orEmpty().forEach { place(it, emptyList()) }
    return out
}

/**
 * The tasks to show under a focused goal: its own and those of the goals below it, leaving out
 * goals that are focused themselves, which list their own.
 */
fun focusTasks(tree: GoalTree, focused: Set<String>): List<Task> {
    fun visit(node: GoalTree): List<Task> =
        if (node.id in focused) emptyList() else node.tasks + node.children.flatMap(::visit)
    return tree.tasks + tree.children.flatMap(::visit)
}

/** Leaves out the tasks under a goal that is over: achieved or abandoned, itself or above. */
fun openForPlanning(tasks: List<Task>, goals: List<Goal>): List<Task> {
    val byId = goals.associateBy { it.id }
    fun over(goalId: String?): Boolean {
        val goal = byId[goalId ?: return false] ?: return false
        return goal.status == "achieved" || goal.status == "abandoned" || over(goal.parentGoalId)
    }
    return tasks.filterNot { over(it.goalId) }
}
