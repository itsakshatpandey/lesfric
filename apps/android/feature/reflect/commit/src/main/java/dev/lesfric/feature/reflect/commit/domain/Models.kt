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
    fun asGoal() = Goal(id, name, description, isRoot, parentGoalId, categoryId, deadline, status, autoPauseMode, autoPauseAfterDays, effectiveDeadline, null, isOverdue)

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

fun summarise(root: GoalTree): TreeSummary {
    var goals = -1
    val taskIds = mutableListOf<String>()
    var completed = 0
    fun visit(node: GoalTree) {
        goals++
        for (task in node.tasks) {
            taskIds += task.id
            if (task.kind == "recurring") completed += task.completionCount
            else if (task.status == "completed") completed++
        }
        node.children.forEach(::visit)
    }
    visit(root)
    return TreeSummary(goals, taskIds, completed)
}

/** "45m", "12h 05m" */
fun hours(minutes: Int): String {
    if (minutes < 60) return "${minutes}m"
    val m = minutes % 60
    return "${minutes / 60}h" + if (m > 0) " ${m.toString().padStart(2, '0')}m" else ""
}

fun plural(n: Int, one: String) = "$n ${if (n == 1) one else one + "s"}"
