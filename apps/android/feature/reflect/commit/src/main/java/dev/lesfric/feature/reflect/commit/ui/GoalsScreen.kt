package dev.lesfric.feature.reflect.commit.ui

import dev.lesfric.core.ui.StatPanels
import kotlinx.serialization.json.put
import kotlinx.serialization.json.buildJsonObject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.draw.drawBehind
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.sp
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Ring
import dev.lesfric.core.ui.Shape
import dev.lesfric.core.ui.bouncy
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.saveable.rememberSaveable
import dev.lesfric.core.ui.Place
import dev.lesfric.core.ui.SceneTitle
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.StatusLabel
import dev.lesfric.core.ui.Tabs
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.feature.reflect.commit.data.CommitRepository
import dev.lesfric.feature.reflect.commit.domain.Goal
import dev.lesfric.feature.reflect.commit.domain.plural
import dev.lesfric.feature.reflect.commit.data.TimeStatsSource
import dev.lesfric.feature.reflect.commit.domain.TreeSummary
import dev.lesfric.feature.reflect.commit.domain.hours
import dev.lesfric.feature.reflect.commit.domain.summarise
import dev.lesfric.feature.reflect.commit.domain.summariseAll
import dev.lesfric.feature.reflect.commit.domain.nestGoals

private sealed interface GoalsSheet {
    data class Form(val goal: Goal?, val parent: Goal?) : GoalsSheet
    data class Delete(val goal: Goal) : GoalsSheet
}

@Composable
internal fun GoalsScreen(repo: CommitRepository, timeStats: TimeStatsSource, today: String, onOpen: (String) -> Unit) {
    val goals = load(repo, Unit) { repo.rootGoals() }
    var filter by remember { mutableStateOf("all") }
    var sheet by remember { mutableStateOf<GoalsSheet?>(null) }
    val all = goals.data.orEmpty()
    val filters = listOf("all", "active", "paused", "achieved", "abandoned")
    val shown = if (filter == "all") all else all.filter { it.status == filter }

    var view by rememberSaveable { mutableStateOf("goals") }
    val trees = load(repo, all.map { it.id }) { all.map { repo.tree(it.id) } }.data
    val overall = trees?.let(::summariseAll)
    val totals = load(repo, "task-totals") { timeStats.taskTotals() }.data
    val allMinutes = totals?.let { by -> overall?.taskIds?.sumOf { by[it] ?: 0 } } ?: 0
    LazyColumn(
        Modifier.fillMaxSize().safeDrawingPadding(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item { SceneTitle(Place.Mountains, "Commit", "What you’re climbing towards") }
        item { Tabs(listOf("goals", "focus now", "calendar", "tasks"), view, { view = it }) }
        when (view) {
            "focus now" -> item { FocusView(repo, timeStats, today, onOpen) }
            "calendar" -> item { CalendarView(repo, today) }
            "tasks" -> item { AllTasks(repo, today) }
            else -> {
                item { LButton("+  New goal", { sheet = GoalsSheet.Form(null, null) }, Modifier.fillMaxWidth(), variant = Variant.Primary) }
                if (all.isNotEmpty()) {
                    item { Overview(all, overall, totals) }
                    item { Tabs(filters, filter, { filter = it }) }
                }
                goals.error?.let {
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            ErrorNote(it)
                            LButton("Try again", goals.retry)
                        }
                    }
                }
                if (goals.data != null && shown.isEmpty()) {
                    item {
                        Text(
                            if (all.isEmpty()) "Start with something big you want to get to. You can break it down after." else "No $filter goals.",
                            style = Type.bodySmall,
                            modifier = Modifier.padding(vertical = 24.dp),
                        )
                    }
                }
                items(nestGoals(shown, trees.orEmpty()), key = { it.goal.id }) { (goal, rails) ->
                    Box(Modifier.folderLines(rails).padding(start = Indent * rails.size)) {
                        GoalRow(repo, goal, today, totals, allMinutes, { onOpen(goal.id) }, { sheet = it })
                    }
                }
                item { StatPanels("commit") }
            }
        }
    }
    when (val s = sheet) {
        is GoalsSheet.Form -> GoalFormSheet(repo, s.goal, s.parent) { sheet = null }
        is GoalsSheet.Delete -> DeleteGoalSheet(repo, s.goal, null, { sheet = null })
        null -> Unit
    }
}

internal val Indent = 22.dp

/** Joins a nested goal to the one it sits in, reaching up across the list's spacing. */
internal fun Modifier.folderLines(rails: List<Boolean>) = drawBehind {
    val step = Indent.toPx()
    val top = -12.dp.toPx()
    val elbow = 36.dp.toPx()
    val width = 2.dp.toPx()
    rails.forEachIndexed { level, carriesOn ->
        val x = step * level + step / 2
        val own = level == rails.lastIndex
        if (own || carriesOn) {
            drawLine(Tokens.lineStrong, Offset(x, top), Offset(x, if (carriesOn) size.height else elbow), width)
        }
        if (own) drawLine(Tokens.lineStrong, Offset(x, elbow), Offset(step * rails.size, elbow), width)
    }
}

@Composable
private fun Overview(goals: List<Goal>, overall: TreeSummary?, totals: Map<String, Int>?) {
    val minutes = totals?.let { by -> overall?.taskIds?.sumOf { by[it] ?: 0 } }
    Column(
        Modifier.fillMaxWidth().card(Tokens.signal).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Column {
            Text(minutes?.let(::hours) ?: "–", style = Type.title.copy(color = Tokens.onSignal))
            Text("given to your goals", style = Type.bodySmall.copy(color = Tokens.onSignal.copy(alpha = 0.6f)))
        }
        OverviewStat(goals.count { it.status == "active" || it.status == "paused" }, "goals in play")
        OverviewStat(overall?.completed ?: 0, "tasks completed")
    }
}

@Composable
internal fun OverviewStat(value: Int, label: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("$value", style = Type.title.copy(fontSize = 24.sp, lineHeight = 28.sp, color = Tokens.onSignal))
        Text(label, style = Type.bodySmall.copy(color = Tokens.onSignal.copy(alpha = 0.6f)))
    }
}

@Composable
private fun GoalRow(
    repo: CommitRepository,
    goal: Goal,
    today: String,
    totals: Map<String, Int>?,
    allMinutes: Int,
    onOpen: () -> Unit,
    show: (GoalsSheet) -> Unit,
) {
    val tree = load(repo, goal.id) { repo.tree(goal.id) }
    val sum = tree.data?.let(::summarise)
    val minutes = if (sum != null && totals != null) sum.taskIds.sumOf { totals[it] ?: 0 } else null
    val scope = rememberCoroutineScope()
    var pinError by remember { mutableStateOf<Throwable?>(null) }
    val source = remember { MutableInteractionSource() }
    val ratio by animateFloatAsState(
        if (minutes != null && allMinutes > 0) minutes.toFloat() / allMinutes else 0f,
        tween(900, easing = FastOutSlowInEasing), label = "bar",
    )
    Row(
        Modifier.fillMaxWidth().bouncy(source).card().clip(Shape)
            .clickable(source, indication = null, onClick = onOpen).padding(start = 20.dp, end = 8.dp, top = 10.dp, bottom = 18.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Column(Modifier.weight(1f).padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
            Text(goal.name, style = Type.name)
            WriteError(pinError)
            Box(Modifier.fillMaxWidth().height(8.dp).background(Tokens.raised, Pill)) {
                if (ratio > 0f) Box(Modifier.fillMaxWidth(ratio).height(8.dp).background(Tokens.signal, Pill))
            }
            if (sum != null) {
                Text("${plural(sum.subgoals, "sub-goal")}  ·  ${minutes?.let(::hours) ?: "–"}  ·  ${sum.completed} completed", style = Type.mono.copy(fontSize = Type.label.fontSize))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                StatusLabel(goal.status)
                goal.effectiveDeadline?.let {
                    Text("${Dates.short(it, today)} · ${Dates.dueIn(it, today)}", style = Type.mono.copy(fontSize = Type.label.fontSize, color = if (goal.isOverdue) Tokens.danger else Tokens.text2))
                }
            }
        }
        OverflowMenu(
            "Actions for ${goal.name}",
            listOf(
                Action("Edit") { show(GoalsSheet.Form(goal, null)) },
                Action(if (goal.isFocused) "Unpin from focus" else "Pin to focus") {
                    scope.launch {
                        try {
                            pinError = null
                            repo.updateGoal(goal.id, buildJsonObject { put("isFocused", !goal.isFocused) })
                        } catch (e: CancellationException) {
                            throw e
                        } catch (e: Exception) {
                            pinError = e
                        }
                    }
                },
                Action("Add sub-goal") { show(GoalsSheet.Form(null, goal)) },
                Action("Delete", danger = true) { show(GoalsSheet.Delete(goal)) },
            ),
        )
    }
}
