package dev.lesfric.feature.reflect.commit.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import dev.lesfric.feature.reflect.commit.data.CommitRepository
import dev.lesfric.feature.reflect.commit.domain.focusTasks
import dev.lesfric.feature.reflect.commit.domain.nestGoals
import dev.lesfric.core.ui.Tokens
import dev.lesfric.feature.reflect.commit.data.TimeStatsSource
import dev.lesfric.feature.reflect.commit.domain.summariseAll
import dev.lesfric.feature.reflect.commit.domain.taskCounts
import dev.lesfric.feature.reflect.commit.domain.hours
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.clip
import dev.lesfric.feature.reflect.commit.data.TimePoint
import dev.lesfric.feature.reflect.commit.domain.Goal
import dev.lesfric.feature.reflect.commit.domain.Upcoming
import dev.lesfric.feature.reflect.commit.domain.upcoming
import dev.lesfric.core.network.Dates
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** Only the goals pinned as the current focus, and what there is to do on them. */
@Composable
internal fun FocusView(repo: CommitRepository, timeStats: TimeStatsSource, today: String, onOpen: (String) -> Unit) {
    val goals = load(repo, "all-goals") { repo.allGoals() }
    val all = goals.data.orEmpty()
    val focused = all.filter { it.isFocused }
    val ids = focused.map { it.id }.toSet()
    val trees = load(repo, ids) { focused.map { repo.tree(it.id) } }.data.orEmpty()
    val totals = load(repo, "task-totals") { timeStats.taskTotals() }.data
    val weeks = load(repo, "week" to ids) { focused.associate { it.id to timeStats.series(it.id, "week") } }.data
    var picking by remember { mutableStateOf(false) }
    // Goals start closed; these are the ones opened to show their tasks.
    var open by rememberSaveable { mutableStateOf(listOf<String>()) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    val scope = rememberCoroutineScope()

    fun pin(id: String, on: Boolean) {
        scope.launch {
            try {
                error = null
                repo.updateGoal(id, buildJsonObject { put("isFocused", on) })
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e
            }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        LButton("+  Pin a goal", { picking = true }, Modifier.fillMaxWidth(), variant = Variant.Primary)
        goals.error?.let {
            ErrorNote(it)
            LButton("Try again", goals.retry)
        }
        WriteError(error)
        if (goals.data != null && focused.isEmpty()) {
            Text("Nothing in focus. Pin the goals you’re working on now, and only they and their tasks show here.", style = Type.bodySmall, modifier = Modifier.padding(vertical = 24.dp))
        }
        if (focused.isNotEmpty()) {
            val sum = summariseAll(trees)
            val counts = taskCounts(trees)
            val minutes = totals?.let { by -> sum.taskIds.sumOf { by[it] ?: 0 } }
            Column(
                Modifier.fillMaxWidth().card(Tokens.signal).padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Column {
                    Text(minutes?.let(::hours) ?: "–", style = Type.title.copy(color = Tokens.onSignal))
                    Text("given to these goals", style = Type.bodySmall.copy(color = Tokens.onSignal.copy(alpha = 0.6f)))
                }
                OverviewStat(focused.size, "goals pinned")
                OverviewStat(counts.open, "tasks open")
                OverviewStat(sum.completed, "tasks completed")
                OverviewStat(counts.overdue, "tasks overdue")
            }
        }
        val places = nestGoals(focused, trees)
        if (focused.isNotEmpty()) {
            // Only the outermost pinned goals are added up, so that no time counts twice.
            val top = places.filter { it.rails.isEmpty() }.map { it.goal.id }
            FocusWeek(focused, top, weeks, upcoming(trees, Dates.addDays(today, 7)))
        }
        for ((goal, rails) in places) key(goal.id) {
            val expanded = goal.id in open
            Box(Modifier.folderLines(rails).padding(start = Indent * rails.size)) {
                Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            if (expanded) "▾" else "▸",
                            style = Type.name,
                            modifier = Modifier
                                .clickable(onClickLabel = if (expanded) "Hide tasks" else "Show tasks") {
                                    open = if (expanded) open - goal.id else open + goal.id
                                }
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                        )
                        Text(goal.name, style = Type.name, modifier = Modifier.weight(1f).clickable { onOpen(goal.id) })
                        OverflowMenu(
                            "Actions for ${goal.name}",
                            listOf(Action("Open goal") { onOpen(goal.id) }, Action("Unpin from focus") { pin(goal.id, false) }),
                        )
                    }
                    trees.firstOrNull { expanded && it.id == goal.id }?.let { tree ->
                        val left = focusTasks(tree, ids).filter { it.status != "completed" && it.status != "cancelled" }
                        TaskList(repo, goal.id, left, today, empty = "Nothing left open here.")
                    }
                }
            }
        }
    }

    if (picking) Sheet("Pin a goal", { picking = false }) {
        val others = all.filter { !it.isFocused }
        val names = all.associate { it.id to it.name }
        if (others.isEmpty()) Text("Every goal is already pinned.", style = Type.bodySmall)
        others.forEach { goal ->
            val parent = goal.parentGoalId?.let(names::get)
            LButton(if (parent == null) goal.name else "$parent / ${goal.name}", {
                picking = false
                pin(goal.id, true)
            }, Modifier.fillMaxWidth())
        }
    }
}

/** How the pinned goals went over the last week, and what is coming up in them. */
@Composable
private fun FocusWeek(goals: List<Goal>, top: List<String>, weeks: Map<String, List<TimePoint>>?, next: Upcoming) {
    // Monday up to today.
    val length = maxOf(1, weeks?.values?.maxOfOrNull { it.size } ?: 0)
    val days = List(length) { day -> top.sumOf { weeks?.get(it)?.getOrNull(day)?.minutes ?: 0 } }
    val rows = goals.map { goal -> goal to (weeks?.get(goal.id)?.sumOf { it.minutes } ?: 0) }.sortedByDescending { it.second }
    val most = rows.maxOfOrNull { it.second }?.coerceAtLeast(1) ?: 1
    fun time(minutes: Int) = if (weeks == null) "–" else hours(minutes)
    val facts = listOf(
        "today" to time(days.last()),
        "this week" to time(days.sum()),
        "days worked" to if (weeks == null) "–" else "${days.count { it > 0 }}/$length",
        "due in 7 days" to "${next.dueSoon}",
        "repeats done today" to "${next.repeatsDone}/${next.repeats}",
    )
    Column(Modifier.fillMaxWidth().card().padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("This week", style = Type.name)
        facts.forEach { (label, value) ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(label, style = Type.bodySmall, modifier = Modifier.weight(1f))
                Text(value, style = Type.name)
            }
        }
        rows.forEach { (goal, minutes) ->
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row {
                    Text(goal.name, style = Type.bodySmall, modifier = Modifier.weight(1f))
                    Text(time(minutes), style = Type.bodySmall)
                }
                Box(Modifier.fillMaxWidth().height(8.dp).clip(CircleShape).background(Tokens.lineStrong)) {
                    Box(Modifier.fillMaxWidth(minutes.toFloat() / most).fillMaxHeight().background(Tokens.signal))
                }
            }
        }
    }
}
