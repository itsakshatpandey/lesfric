package dev.lesfric.feature.reflect.commit.ui

import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.SearchChoice
import dev.lesfric.core.ui.DateField
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Shape
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.feature.reflect.commit.data.CommitRepository
import dev.lesfric.feature.reflect.commit.domain.Goal
import dev.lesfric.feature.reflect.commit.domain.plural
import dev.lesfric.feature.reflect.commit.domain.summarise
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** Creates a goal (top-level, or under [parent]) or edits [goal]. */
@Composable
internal fun GoalFormSheet(repo: CommitRepository, goal: Goal?, parent: Goal?, onDismiss: () -> Unit) {
    var name by remember { mutableStateOf(goal?.name ?: "") }
    var description by remember { mutableStateOf(goal?.description ?: "") }
    var deadline by remember { mutableStateOf(goal?.deadline) }
    var status by remember { mutableStateOf(goal?.status ?: "active") }
    var mode by remember { mutableStateOf(goal?.autoPauseMode ?: "inherit") }
    var days by remember { mutableStateOf((goal?.autoPauseAfterDays ?: 10).toString()) }
    var isRoot by remember { mutableStateOf(goal?.isRoot ?: false) }
    var isFocused by remember { mutableStateOf(goal?.isFocused ?: false) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val nested = if (goal != null) goal.parentGoalId != null else parent != null
    var categoryId by remember { mutableStateOf(goal?.categoryId ?: "") }
    val loadCategories = LocalSlots.current.categories
    val categories = loadCategories?.let { fetch -> load(repo, "categories") { fetch() }.data }
    val parentId = goal?.parentGoalId ?: parent?.id
    // A category belongs to the whole subtree, so under a categorised parent there is no choice.
    val above = parentId?.let { load(repo, "category-of" to it) { repo.goal(it) }.data }
    val inherited = above?.categoryId

    fun save(clamp: Boolean = false) {
        val body = buildJsonObject {
            put("name", name.trim())
            put("description", JsonPrimitive(description.trim().ifEmpty { null }))
            put("deadline", JsonPrimitive(deadline))
            put("autoPauseMode", mode)
            put("autoPauseAfterDays", JsonPrimitive(if (mode == "on") days.toIntOrNull() else null))
            if (nested) put("isRoot", isRoot)
            put("isFocused", isFocused)
            val category = categoryId.ifEmpty { null }
            if (if (goal != null) category != goal.categoryId else category != null && inherited == null) put("categoryId", JsonPrimitive(category))
            if (goal != null && status != goal.status) put("status", status)
            if (goal == null && parent != null) put("parentGoalId", parent.id)
        }
        // The server can refuse a deadline with a choice to make, which needs the form.
        if (deadline == goal?.deadline || (goal == null && parent == null)) {
            if (goal != null) repo.editGoalSoon(goal, body) else repo.addGoalSoon(body)
            return onDismiss()
        }
        busy = true
        scope.launch {
            try {
                if (goal != null) repo.updateGoal(goal.id, body, clamp) else repo.createGoal(body)
                onDismiss()
            } catch (e: Exception) {
                error = e
                busy = false
            }
        }
    }

    val title = when {
        goal != null -> "Edit goal"
        parent != null -> "New sub-goal of ${parent.name}"
        else -> "New goal"
    }
    Sheet(title, onDismiss) {
        LTextField("Name", name, { name = it })
        LTextField("Description (optional)", description, { description = it }, singleLine = false, minLines = 2)
        DateField("Deadline (optional)", deadline) { deadline = it }
        if (goal != null) {
            Choice("Status", listOf("active", "paused", "achieved", "abandoned").map { it to it }, status) { status = it }
        }
        if (categories != null && (parentId == null || above != null)) {
            if (inherited != null) {
                Text("Category: ${categories.firstOrNull { it.id == inherited }?.name ?: "…"}, from ${above?.name}", style = Type.bodySmall)
            } else {
                val usable = categories.filter { !it.archived || it.id == categoryId }
                SearchChoice("Category (shared with its sub-goals)", listOf("" to "No category") + usable.map { it.id to it.name }, categoryId) { categoryId = it }
            }
        }
        Choice(
            "Auto-pause",
            listOf("inherit" to if (nested) "Same as parent" else "Not set", "on" to "When idle for…", "off" to "Never"),
            mode,
        ) { mode = it }
        if (mode == "on") LTextField("Days without activity", days, { days = it }, keyboardType = KeyboardType.Number)
        if (nested) {
            Row(Modifier.clickable { isRoot = !isRoot }, verticalAlignment = Alignment.CenterVertically) {
                Checkbox(isRoot, { isRoot = it })
                Text("Also show on the Commit page", style = Type.body)
            }
        }
        Row(Modifier.clickable { isFocused = !isFocused }, verticalAlignment = Alignment.CenterVertically) {
            Checkbox(isFocused, { isFocused = it })
            Text("Pin to Focus now", style = Type.body)
        }
        WriteError(error, if (goal != null) ({ save(clamp = true) }) else null)
        SheetActions(if (goal != null) "Save" else "Create goal", { save() }, onDismiss, enabled = !busy && name.isNotBlank())
    }
}

/**
 * Deleting a goal. If it has sub-goals they can be kept: moved under [parentName],
 * or made top-level when that is null.
 */
@Composable
internal fun DeleteGoalSheet(
    repo: CommitRepository,
    goal: Goal,
    parentName: String?,
    onDismiss: () -> Unit,
    onDeleted: () -> Unit = {},
) {
    // Not an old copy: what it says decides what is deleted.
    val tree = load(repo, goal.id, fresh = true) { repo.tree(goal.id) }
    val keep = if (parentName == null) "promote" else "reparent"
    var strategy by remember { mutableStateOf(keep) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val data = tree.data
    val children = data?.children?.size ?: 0

    Sheet("Delete “${goal.name}”", onDismiss) {
        if (data == null) {
            ErrorNote(tree.error)
        } else if (children > 0) {
            val all = summarise(data)
            Option(
                strategy == keep,
                if (parentName == null) "Keep the sub-goals as top-level goals" else "Keep the sub-goals, move them under $parentName",
                "Deletes this goal and ${plural(data.tasks.size, "task")} directly on it. ${plural(children, "sub-goal")} and everything inside stays.",
            ) { strategy = keep }
            Option(
                strategy == "cascade",
                "Delete everything",
                "Deletes this goal, all ${plural(all.subgoals, "sub-goal")} below it and ${plural(all.tasks, "task")}.",
            ) { strategy = "cascade" }
        } else {
            val detail = if (data.tasks.isNotEmpty()) "This also deletes its ${plural(data.tasks.size, "task")}." else "It has no sub-goals or tasks."
            Text("$detail This can't be undone.", style = Type.bodySmall)
        }
        WriteError(error)
        SheetActions("Delete", {
            if (data != null && (children == 0 || strategy == "cascade")) {
                repo.deleteGoalSoon(data)
                onDismiss()
                return@SheetActions onDeleted()
            }
            busy = true
            scope.launch {
                try {
                    repo.deleteGoal(goal.id, strategy)
                    onDismiss()
                    onDeleted()
                } catch (e: Exception) {
                    error = e
                    busy = false
                }
            }
        }, onDismiss, variant = Variant.Danger, enabled = data != null && !busy)
    }
}

@Composable
private fun Option(selected: Boolean, title: String, detail: String, onClick: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().border(1.dp, if (selected) Tokens.signal else Tokens.lineStrong, Shape)
            .clickable(onClick = onClick).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Text(title, style = Type.name)
        Text(detail, style = Type.bodySmall)
    }
}
