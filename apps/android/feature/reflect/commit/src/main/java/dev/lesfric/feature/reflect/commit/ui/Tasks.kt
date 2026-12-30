package dev.lesfric.feature.reflect.commit.ui

import dev.lesfric.core.network.isNew
import dev.lesfric.core.ui.unsaved
import dev.lesfric.feature.reflect.commit.domain.Ref
import dev.lesfric.feature.reflect.commit.domain.hours
import dev.lesfric.feature.reflect.commit.domain.plural
import dev.lesfric.feature.reflect.commit.domain.Goal
import dev.lesfric.core.ui.SearchChoice
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.DateField
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material3.Icon
import androidx.compose.runtime.key
import androidx.compose.ui.graphics.graphicsLayer
import dev.lesfric.core.ui.card
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Shape
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.StatusLabel
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.feature.reflect.commit.data.CommitRepository
import dev.lesfric.feature.reflect.commit.domain.Task
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

private val dayNames = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")

/** The status changes the API allows, worded as actions. Keep in step with the backend. */
internal fun statusMoves(kind: String, from: String): List<Pair<String, String>> {
    val cancel = "cancelled" to "Cancel task"
    // A one-off task is completed with its tick, which on a repeating one only marks today.
    val complete = ("completed" to "Complete for good").takeIf { kind == "recurring" }
    return when (from) {
        "not_started" -> listOf("started" to "Start", cancel)
        "started" -> listOfNotNull("paused" to "Pause", complete, cancel)
        "paused" -> listOfNotNull("started" to "Resume", complete, cancel)
        "completed" -> listOf("started" to "Reopen")
        "cancelled" -> listOf((if (kind == "recurring") "started" else "not_started") to "Restore")
        else -> emptyList()
    }
}

internal fun Task.describeRecurrence(): String = when (recurrence?.type) {
    "daily" -> "every day"
    "weekly" -> recurrence.daysOfWeek.orEmpty().joinToString(" ") { dayNames[it - 1] }
    "interval" -> "every ${recurrence.everyNDays} days"
    else -> ""
}

/** A finished task has to be reopened first, and a repeating one can't lose its history. */
private fun Task.canChangeKind() = if (kind == "recurring") completionCount == 0 else status != "completed"

private sealed interface TaskSheet {
    data class Form(val task: Task?, val repeat: Boolean = false) : TaskSheet
    data class Delete(val task: Task) : TaskSheet
}

@Composable
internal fun TaskList(repo: CommitRepository, goalId: String?, tasks: List<Task>, today: String, empty: String = "No tasks on this goal yet.", header: Boolean = true) {
    var sheet by remember { mutableStateOf<TaskSheet?>(null) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    val scope = rememberCoroutineScope()
    /** For what the server has to do before there is anything to show. */
    fun run(block: suspend () -> Unit) {
        scope.launch {
            try {
                error = null
                block()
            } catch (e: Exception) {
                error = e
            }
        }
    }

    if (header) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Label("Tasks", Modifier.weight(1f))
            LButton("+  Task", { sheet = TaskSheet.Form(null) })
        }
    }
    WriteError(error)
    if (tasks.isEmpty()) Text(empty, style = Type.bodySmall)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        for (task in tasks) key(task.id) {
            val recurring = task.kind == "recurring"
            // Ticking a repeating task marks today, until the whole task is completed.
            val daily = recurring && task.status != "completed"
            val done = if (daily) task.isDoneToday == true else task.status == "completed"
            val canToggle = task.status != "cancelled" && (!daily || done || (task.status == "started" && task.isScheduledToday == true))
            val tick by animateFloatAsState(if (done) 1f else 0f, spring(dampingRatio = 0.35f, stiffness = Spring.StiffnessMediumLow), label = "tick")
            val fill by animateColorAsState(if (done) Tokens.signal else Tokens.raised, tween(200), label = "fill")
            Row(Modifier.fillMaxWidth().unsaved(task.id).card().padding(start = 14.dp, end = 6.dp, top = 10.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(44.dp)
                        .clickable(enabled = canToggle) {
                            if (daily) repo.setDoneSoon(task.id, today, today, !done)
                            else repo.setStatusSoon(task.id, if (done) "started" else "completed")
                        }
                        .semantics { contentDescription = "${if (done) "Mark not done" else "Mark done"}: ${task.name}" },
                    contentAlignment = Alignment.CenterStart,
                ) {
                    Box(
                        Modifier.size(32.dp)
                            .background(fill, CircleShape)
                            .border(2.dp, if (done) Tokens.signal else if (canToggle) Tokens.lineStrong else Tokens.line, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        if (done) {
                            Icon(
                                Icons.Rounded.Check, null,
                                Modifier.size(20.dp).graphicsLayer {
                                    scaleX = tick
                                    scaleY = tick
                                },
                                tint = Tokens.onSignal,
                            )
                        }
                    }
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Text(
                        task.name,
                        style = Type.body.copy(
                            color = if (task.status in listOf("completed", "cancelled")) Tokens.text3 else Tokens.text,
                            textDecoration = if (task.status in listOf("completed", "cancelled")) TextDecoration.LineThrough else null,
                        ),
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        StatusLabel(task.status)
                        LocalTaskTotals.current[task.id]?.takeIf { it > 0 }?.let {
                            Text("${hours(it)} spent", style = Type.label.copy(color = Tokens.text2))
                        }
                        if (recurring) Text(task.describeRecurrence(), style = Type.label.copy(color = Tokens.text2))
                        if (header && goalId == null && task.goalName.isNotEmpty()) Text(task.goalName, style = Type.label, maxLines = 1, modifier = Modifier.weight(1f, fill = false))
                        task.effectiveDeadline?.let {
                            Text(Dates.short(it, today), style = Type.label.copy(color = if (task.isOverdue) Tokens.danger else Tokens.text2))
                        }
                    }
                    if (recurring) History(repo, task.id, today)
                    val notes = LocalTaskNotes.current[task.id].orEmpty()
                    if (notes.isNotEmpty()) {
                        var showNotes by remember { mutableStateOf(false) }
                        Text(
                            plural(notes.size, "note") + if (showNotes) "  ▾" else "  ▸",
                            style = Type.label.copy(color = Tokens.text2),
                            modifier = Modifier.clickable { showNotes = !showNotes }.padding(vertical = 4.dp),
                        )
                        if (showNotes) notes.forEach { NoteCard(it, today, named = false) }
                    }
                }
                if (task.status !in listOf("completed", "cancelled")) LocalSlots.current.taskAction(task)
                OverflowMenu(
                    "Actions for ${task.name}",
                    statusMoves(task.kind, task.status).map { (to, label) ->
                        Action(label) { repo.setStatusSoon(task.id, to) }
                    } + listOfNotNull(
                        Action("Edit") { sheet = TaskSheet.Form(task) },
                        Action("Make recurring") { sheet = TaskSheet.Form(task, repeat = true) }.takeIf { !recurring && task.canChangeKind() },
                        Action("Turn into a sub-goal") { run { repo.convertTaskToGoal(task.id) } },
                        Action("Delete", danger = true) { sheet = TaskSheet.Delete(task) },
                    ),
                )
            }
        }
    }
    when (val s = sheet) {
        is TaskSheet.Form -> TaskFormSheet(repo, goalId, s.task, s.repeat) { sheet = null }
        is TaskSheet.Delete -> Sheet("Delete “${s.task.name}”", { sheet = null }) {
            Text(if (s.task.kind == "recurring") "This also deletes its completion history. This can't be undone." else "This can't be undone.", style = Type.bodySmall)
            SheetActions("Delete", {
                sheet = null
                repo.deleteTaskSoon(s.task.id)
            }, { sheet = null }, variant = Variant.Danger)
        }
        null -> Unit
    }
}

/** The last 28 days: done, missed, or not scheduled. */
@Composable
private fun History(repo: CommitRepository, taskId: String, today: String) {
    val from = Dates.addDays(today, -27)
    val history = load(repo, taskId) { repo.completions(taskId, from, today) }.data ?: return
    Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        for (i in 0L..27L) {
            val date = Dates.addDays(from, i)
            val color = when (date) {
                in history.missedDates -> Tokens.lineStrong
                in history.scheduledDates -> if (date == today) Tokens.text3 else Tokens.signal
                else -> Tokens.line
            }
            Box(Modifier.width(5.dp).height(10.dp).background(color))
        }
    }
}

/** Every goal, indented under its parent, after "No goal". */
private fun goalChoices(goals: List<Goal>): List<Pair<String, String>> {
    val ids = goals.map { it.id }.toSet()
    val children = goals.groupBy { g -> g.parentGoalId?.takeIf { it in ids } }
    fun walk(parent: String?, depth: Int): List<Pair<String, String>> =
        children[parent].orEmpty().flatMap { listOf(it.id to "    ".repeat(depth) + it.name) + walk(it.id, depth + 1) }
    return listOf("" to "No goal") + walk(null, 0)
}

@Composable
internal fun TaskFormSheet(repo: CommitRepository, goalId: String?, task: Task?, repeat: Boolean, onDismiss: () -> Unit) {
    var name by remember { mutableStateOf(task?.name ?: "") }
    var description by remember { mutableStateOf(task?.description ?: "") }
    var kind by remember { mutableStateOf(if (repeat) "recurring" else task?.kind ?: "one_off") }
    var deadline by remember { mutableStateOf(task?.deadline) }
    var type by remember { mutableStateOf(task?.recurrence?.type ?: "daily") }
    var days by remember { mutableStateOf(task?.recurrence?.daysOfWeek ?: listOf(1, 3, 5)) }
    // Null is today, which the server takes when nothing is said.
    var startsOn by remember { mutableStateOf(task?.startsOn) }
    var every by remember { mutableStateOf((task?.recurrence?.everyNDays ?: 3).toString()) }
    // Empty means no goal.
    val before = (if (task != null) task.goalId else goalId).orEmpty()
    var goal by remember { mutableStateOf(before) }
    val goals = load(repo, "all-goals") { repo.allGoals() }.data
    // Only a task without a goal has a category of its own. Empty means none.
    var category by remember { mutableStateOf(task?.categoryId.orEmpty()) }
    val fetchCategories = LocalSlots.current.categories
    val categories = load(repo, "task-categories") { fetchCategories?.invoke().orEmpty() }.data.orEmpty()
    var error by remember { mutableStateOf<Throwable?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    fun save(clamp: Boolean = false) {
        val body = buildJsonObject {
            put("name", name.trim())
            put("description", JsonPrimitive(description.trim().ifEmpty { null }))
            if (task == null || kind != task.kind) put("kind", kind)
            if (task != null && goal != before) put("goalId", JsonPrimitive(goal.ifEmpty { null }))
            if (goal.isEmpty() && category != task?.categoryId.orEmpty()) {
                put("categoryId", JsonPrimitive(category.ifEmpty { null }))
            }
            if (kind == "recurring") putJsonObject("recurrence") {
                put("type", type)
                if (type == "weekly") put("daysOfWeek", JsonArray(days.sorted().map(::JsonPrimitive)))
                if (type == "interval") put("everyNDays", every.toIntOrNull() ?: 0)
                startsOn?.let { put("startsOn", it) }
            } else {
                put("deadline", JsonPrimitive(deadline))
            }
        }
        // The server can refuse a deadline or a goal with a choice to make, which needs the form.
        if (task == null && (deadline == null || goal.isEmpty() || kind == "recurring")) {
            repo.addTaskSoon(goals?.firstOrNull { it.id == goal }?.let { Ref(it.id, it.name) } ?: goal.takeIf { it.isNotEmpty() }?.let { Ref(it, "") }, body)
            return onDismiss()
        }
        if (task != null && kind == task.kind && goal == before && (kind == "recurring" || deadline == task.deadline)) {
            repo.editTaskSoon(task, body)
            return onDismiss()
        }
        busy = true
        scope.launch {
            try {
                if (task == null) { if (goal.isEmpty()) repo.createAnyTask(body) else repo.createTask(goal, body) } else repo.updateTask(task.id, body, clamp)
                onDismiss()
            } catch (e: Exception) {
                error = e
                busy = false
            }
        }
    }

    Sheet(if (task == null) "New task" else "Edit task", onDismiss) {
        LTextField("Name", name, { name = it })
        LTextField("Description (optional)", description, { description = it }, singleLine = false, minLines = 2)
        if (goals != null) {
            SearchChoice("Goal", goalChoices(goals.filterNot { isNew(it.id) }), goal, createLabel = "New goal", onCreate = { typed ->
                if (typed.isNotBlank()) scope.launch {
                    try {
                        goal = repo.createGoal(buildJsonObject { put("name", typed) }).id
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        error = e
                    }
                } else error = IllegalArgumentException("Type the goal’s name in the box first")
            }) { goal = it }
        }
        if (goal.isEmpty() && categories.isNotEmpty()) {
            val options = listOf("" to "No category") + categories.filter { !it.archived || it.id == category }.map { it.id to it.name }
            SearchChoice("Category", options, category) { category = it }
        }
        if (task == null || task.canChangeKind()) {
            Choice("Kind", listOf("one_off" to "Once", "recurring" to "Repeating"), kind) { kind = it }
        }
        if (kind == "recurring") {
            Choice("Repeats", listOf("daily" to "Every day", "weekly" to "On certain days", "interval" to "Every few days"), type) { type = it }
            DateField("Starting (today if empty)", startsOn) { startsOn = it }
            if (type == "weekly") {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                    dayNames.forEachIndexed { i, label ->
                        val on = i + 1 in days
                        Box(
                            Modifier.weight(1f).height(42.dp)
                                .background(if (on) Tokens.signal else Tokens.bg, Shape)
                                .border(1.dp, if (on) Tokens.signal else Tokens.lineStrong, Shape)
                                .clickable { days = if (on) days - (i + 1) else days + (i + 1) },
                            contentAlignment = Alignment.Center,
                        ) { Text(label.take(2), style = Type.bodySmall.copy(color = if (on) Tokens.onSignal else Tokens.text2)) }
                    }
                }
            }
            if (type == "interval") LTextField("Every how many days", every, { every = it }, keyboardType = KeyboardType.Number)
        } else {
            DateField("Deadline (optional)", deadline) { deadline = it }
        }
        WriteError(error, if (task != null) ({ save(clamp = true) }) else null)
        SheetActions(if (task == null) "Add task" else "Save", { save() }, onDismiss, enabled = !busy && name.isNotBlank())
    }
}
