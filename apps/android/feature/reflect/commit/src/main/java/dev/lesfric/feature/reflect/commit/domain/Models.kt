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
    val goalId: String,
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
    val tasks: Int,
    /** One-off tasks that count towards progress (cancelled ones don't). */
    val countable: Int,
    val done: Int,
)

fun summarise(root: GoalTree): TreeSummary {
    var goals = -1
    var tasks = 0
    var countable = 0
    var done = 0
    fun visit(node: GoalTree) {
        goals++
        for (task in node.tasks) {
            tasks++
            if (task.kind != "one_off" || task.status == "cancelled") continue
            countable++
            if (task.status == "completed") done++
        }
        node.children.forEach(::visit)
    }
    visit(root)
    return TreeSummary(goals, tasks, countable, done)
}

fun plural(n: Int, one: String) = "$n ${if (n == 1) one else one + "s"}"
