package dev.lesfric.feature.reflect.commit.ui

import dev.lesfric.feature.reflect.commit.domain.collapsedIds
import kotlinx.serialization.json.put
import kotlinx.serialization.json.buildJsonObject
import dev.lesfric.core.ui.LocalPhotoSlots
import dev.lesfric.core.ui.IconTap
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.ui.draw.clip
import dev.lesfric.core.ui.Ring
import dev.lesfric.core.ui.card
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Shape
import dev.lesfric.core.ui.StatusLabel
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.feature.reflect.commit.data.CommitRepository
import dev.lesfric.feature.reflect.commit.data.TimeStatsSource
import dev.lesfric.feature.reflect.commit.domain.Goal
import dev.lesfric.feature.reflect.commit.domain.GoalTree
import dev.lesfric.feature.reflect.commit.domain.hours
import dev.lesfric.feature.reflect.commit.domain.plural
import dev.lesfric.feature.reflect.commit.domain.summarise
import kotlinx.coroutines.launch

private enum class GoalSheet { SubGoal, Edit, Delete }

@Composable
internal fun GoalScreen(
    repo: CommitRepository,
    timeStats: TimeStatsSource,
    id: String,
    today: String,
    onBack: () -> Unit,
    onOpenGoal: (String) -> Unit,
    onOpenTree: (String) -> Unit,
) {
    val goalLoad = load(repo, id) { repo.goal(id) }
    val tree = load(repo, id) { repo.tree(id) }
    var sheet by remember { mutableStateOf<GoalSheet?>(null) }
    var expanded by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    val scope = rememberCoroutineScope()

    Column(Modifier.fillMaxSize().safeDrawingPadding()) {
        val goal = goalLoad.data
        Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 12.dp, top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            IconTap(Icons.AutoMirrored.Rounded.ArrowBack, "Back", onBack)
            Text(
                (listOf("goals") + goal?.path.orEmpty().map { it.name }).joinToString("  /  "),
                style = Type.label.copy(color = Tokens.text2),
                maxLines = 1,
                overflow = TextOverflow.StartEllipsis,
                modifier = Modifier.weight(1f).padding(horizontal = 6.dp),
            )
            if (goal != null) {
                val emptyLeaf = tree.data?.let { it.children.isEmpty() && it.tasks.isEmpty() } == true
                val convert = if (goal.parentGoalId != null && emptyLeaf) listOf(Action("Turn into a task") {
                    scope.launch {
                        try {
                            repo.convertGoalToTask(id)
                            onBack()
                        } catch (e: Exception) {
                            error = e
                        }
                    }
                }) else emptyList()
                val pin = Action(if (goal.isFocused) "Unpin from focus" else "Pin to focus") {
                    scope.launch {
                        try {
                            repo.updateGoal(id, buildJsonObject { put("isFocused", !goal.isFocused) })
                        } catch (e: Exception) {
                            error = e
                        }
                    }
                }
                OverflowMenu("More actions", listOf(pin) + convert + Action("Delete goal", danger = true) { sheet = GoalSheet.Delete })
            }
        }
        if (goal == null) {
            goalLoad.error?.let {
                Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    ErrorNote(it)
                    LButton("Try again", goalLoad.retry)
                }
            }
            return@Column
        }
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            StatusLabel(goal.status)
            Text(goal.name, style = Type.title)
            goal.description?.let { Text(it, style = Type.bodySmall) }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                LButton("+  Sub-goal", { sheet = GoalSheet.SubGoal }, Modifier.weight(1f), variant = Variant.Primary)
                LButton("Edit", { sheet = GoalSheet.Edit }, Modifier.weight(1f))
            }
            WriteError(error)
            Progress(repo, timeStats, tree.data)
            Readout(goal, tree.data, today)
            Box(Modifier.height(6.dp))
            val notes = load(repo, "notes-$id") { timeStats.notes(id) }
            tree.data?.let { root ->
                CompositionLocalProvider(LocalTaskNotes provides byTask(notes.data.orEmpty())) {
                    TaskList(repo, id, root.tasks, today)
                    SubGoalTasks(repo, root, today, onOpenGoal)
                }
            }
            notes.error?.let { ErrorNote(it) }
            TimeNotesSection(notes.data.orEmpty(), today)
            LocalSlots.current.goalExtra(id)
            LocalPhotoSlots.current?.Photos("goal", id)
            Box(Modifier.height(6.dp))
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Label("Tree", Modifier.weight(1f))
                LButton("Open full tree", { onOpenTree(id) }, variant = Variant.Ghost)
            }
            tree.data?.let { root ->
                // Re-keyed on resize, so it fits itself to the new height.
                key(expanded) {
                    Box(Modifier.fillMaxWidth().height(if (expanded) 420.dp else 210.dp).card().clip(Shape)) {
                        TreeCanvas(root, collapsedIds(root, emptySet()), totals = null, onOpen = { if (it.id != id) onOpenGoal(it.id) }, onActions = null, onMove = null)
                    }
                }
                if (root.children.isNotEmpty()) LButton(if (expanded) "Show less" else "Expand", { expanded = !expanded })
            }
            Box(Modifier.height(6.dp))
            TimePanels(repo, timeStats, id)
        }
    }

    val goal = goalLoad.data ?: return
    val dismiss = { sheet = null }
    when (sheet) {
        GoalSheet.SubGoal -> GoalFormSheet(repo, null, goal, dismiss)
        GoalSheet.Edit -> GoalFormSheet(repo, goal, null, dismiss)
        GoalSheet.Delete -> DeleteGoalSheet(repo, goal, goal.path.lastOrNull()?.name, dismiss, onDeleted = onBack)
        null -> Unit
    }
}

/** Every goal under this one that has tasks, in tree order, named by the way down to it. */
private fun goalsBelow(tree: GoalTree, path: List<String> = emptyList()): List<Pair<String, GoalTree>> =
    tree.children.flatMap { child ->
        val names = path + child.name
        listOf(names.joinToString(" › ") to child) + goalsBelow(child, names)
    }

/** The tasks of the goals under this one, grouped by goal. */
@Composable
private fun SubGoalTasks(repo: CommitRepository, tree: GoalTree, today: String, onOpenGoal: (String) -> Unit) {
    var folded by remember { mutableStateOf(emptySet<String>()) }
    goalsBelow(tree).filter { it.second.tasks.isNotEmpty() }.forEach { (name, goal) ->
        key(goal.id) {
            val open = goal.id !in folded
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Label(
                    "${if (open) "▾" else "▸"}  $name (${goal.tasks.size})",
                    Modifier.weight(1f).clickable { folded = if (open) folded + goal.id else folded - goal.id }.padding(vertical = 8.dp),
                )
                LButton("Open", { onOpenGoal(goal.id) }, variant = Variant.Ghost)
            }
            if (open) TaskList(repo, goal.id, goal.tasks, today, header = false)
        }
    }
}

@Composable
private fun Progress(repo: CommitRepository, timeStats: TimeStatsSource, tree: GoalTree?) {
    val sum = tree?.let(::summarise) ?: return
    val totals = load(repo, "task-totals") { timeStats.taskTotals() }.data
    val minutes = totals?.let { by -> sum.taskIds.sumOf { by[it] ?: 0 } }
    Column(
        Modifier.fillMaxWidth().card(Tokens.signal).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(minutes?.let(::hours) ?: "–", style = Type.title.copy(color = Tokens.onSignal))
        Text("given to this goal, sub-goals included", style = Type.bodySmall.copy(color = Tokens.onSignal.copy(alpha = 0.6f)))
        Text("${plural(sum.completed, "task")} completed", style = Type.bodySmall.copy(color = Tokens.onSignal))
    }
}

@Composable
private fun Readout(goal: Goal, tree: GoalTree?, today: String) {
    val sum = tree?.let(::summarise)
    val due = goal.effectiveDeadline
    val pause = goal.effectiveAutoPause
    val rows = listOfNotNull(
        "Deadline" to (due?.let { "${Dates.short(it, today)} · ${Dates.dueIn(it, today)}" + (goal.deadlineInheritedFrom?.let { from -> " · from ${from.name}" } ?: "") } ?: "none"),
                sum?.let { "Sub-goals" to "${it.subgoals}" },
        goal.lastActivityAt?.let { "Last activity" to Dates.ago(it) },
        pause?.let { "Auto-pause" to if (it.enabled) "after ${it.afterDays} idle days" else "off" },
    )
    Column(Modifier.fillMaxWidth().card().padding(horizontal = 20.dp, vertical = 6.dp)) {
        for ((label, value) in rows) {
            Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Label(label, Modifier.weight(0.42f))
                Text(value, style = Type.mono.copy(color = Tokens.text), modifier = Modifier.weight(0.58f))
            }
        }
    }
}
