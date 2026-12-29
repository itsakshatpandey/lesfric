package dev.lesfric.feature.reflect.day

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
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
import dev.lesfric.core.network.Dates
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Segmented
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.time.LocalTime
import kotlin.math.roundToInt

/** Runs writes and keeps the last one's error. */
internal class Writes(val error: String?, val run: (suspend () -> Unit) -> Unit)

@Composable
internal fun writes(): Writes {
    val scope = rememberCoroutineScope()
    var error by remember { mutableStateOf<String?>(null) }
    return Writes(error) { block ->
        scope.launch {
            try {
                error = null
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.displayMessage()
            }
        }
    }
}

@Composable
private fun Card(title: String, action: String? = null, onAction: () -> Unit = {}, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(title, style = Type.heading, modifier = Modifier.weight(1f))
            if (action != null) LButton(action, onAction)
        }
        content()
    }
}

@Composable
private fun Bar(share: Float) {
    Box(Modifier.fillMaxWidth().height(6.dp).background(Tokens.raised, Pill)) {
        if (share > 0) Box(Modifier.fillMaxWidth(share).height(6.dp).background(Tokens.signal, Pill))
    }
}

/** A goal's week so far. Tapping it sets the aim. */
@Composable
private fun PaceRow(goal: GoalPace, share: Int? = null, onClick: () -> Unit) {
    Column(Modifier.fillMaxWidth().clickable(onClick = onClick), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(goal.name, style = Type.body, modifier = Modifier.weight(1f))
            if (share != null) Text("$share%", style = Type.mono)
        }
        goal.aim?.text?.let { Text(it, style = Type.bodySmall) }
        Label(paceLine(goal))
        paceShare(goal)?.let { Bar(it) }
    }
}

@Composable
private fun AimSheet(repo: DayRepository, goal: GoalPace, week: String, onDismiss: () -> Unit) {
    var text by remember { mutableStateOf(goal.aim?.text.orEmpty()) }
    var hours by remember { mutableStateOf(goal.aim?.hours?.let(::number).orEmpty()) }
    val save = writes()
    val wanted = hours.trim().toDoubleOrNull()?.takeIf { it > 0 && it <= 168 }
    Sheet("This week: ${goal.name}", onDismiss) {
        LTextField("Aim, in your words (optional)", text, { text = it.take(200) }, placeholder = "Half of the course, 15 problems")
        LTextField("Hours (optional)", hours, { hours = it.take(5) }, keyboardType = KeyboardType.Decimal, placeholder = goal.usualMinutes?.let { "usually ${hoursText(it)}" })
        Text("It carries over to later weeks until you change it. Clear both to remove it.", style = Type.bodySmall)
        ErrorNote(save.error)
        SheetActions("Save", {
            save.run {
                // Changed words are a new aim, so an earlier mark no longer applies.
                val mark = goal.aim?.takeIf { it.text == text.trim().ifEmpty { null } }?.mark
                repo.setAim(goal.goalId, week, text.trim().ifEmpty { null }, wanted, mark)
                onDismiss()
            }
        }, onDismiss, enabled = hours.isBlank() || wanted != null)
    }
}

/** One goal and, indented under it, the goals below. */
@Composable
private fun PaceBranch(node: PaceNode, depth: Int, total: Int, onClick: (GoalPace) -> Unit) {
    Box(Modifier.padding(start = (depth * 14).coerceAtMost(56).dp)) {
        PaceRow(node.goal, weekShare(node.goal.minutes, total)) { onClick(node.goal) }
    }
    node.children.forEach { PaceBranch(it, depth + 1, total, onClick) }
}

/** How the week is going, as the tree of goals, on today's page. */
@Composable
internal fun PaceCard(repo: DayRepository, today: String) {
    val loaded = load(repo, "week-$today") { repo.week(today) }
    val week = loaded.data ?: return
    val roots = paceTree(week.goals)
    if (roots.isEmpty()) return
    var editing by remember { mutableStateOf<GoalPace?>(null) }
    Card("This week") {
        roots.forEach { PaceBranch(it, 0, week.totalMinutes) { goal -> editing = goal } }
    }
    editing?.let { AimSheet(repo, it, week.week) { editing = null } }
}

/** A goal's week and aim, on its page in Commit. */
@Composable
fun GoalPaceCard(repo: DayRepository, timezone: String, goalId: String) {
    val today = Dates.today(timezone)
    val week = load(repo, "week-$today") { repo.week(today) }.data ?: return
    val goal = week.goals.firstOrNull { it.goalId == goalId && it.status == "active" } ?: return
    var editing by remember { mutableStateOf(false) }
    Card("This week", if (goal.aim == null) "Aim" else "Edit", { editing = true }) {
        PaceRow(goal) { editing = true }
    }
    if (editing) AimSheet(repo, goal, week.week) { editing = false }
}

@Composable
internal fun PlannedActualCard(data: DayRecords) {
    val rows = plannedVsActual(data.calendar.scheduled, data.entries, System.currentTimeMillis())
    if (rows.isEmpty()) return
    Card("Planned and actual") {
        rows.forEach {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(it.name, style = Type.body, modifier = Modifier.weight(1f))
                Text("${hoursText(it.actual)} of ${hoursText(it.planned)}", style = Type.mono)
            }
        }
    }
}

private val weekDays = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")

/** A new plan when [plan] has no id, else that plan. */
@Composable
internal fun PlanSheet(repo: DayRepository, plan: IfThen, onSaved: suspend () -> Unit = {}, onDismiss: () -> Unit) {
    val choices = load(repo, "choices") { repo.choices() }
    var label by remember { mutableStateOf(plan.label) }
    var taskId by remember { mutableStateOf(plan.taskId.orEmpty()) }
    var trigger by remember { mutableStateOf(if (plan.trigger == "after") "after something" else "at a time") }
    var time by remember { mutableStateOf(clockOfMinute(plan.minute ?: (19 * 60))) }
    var days by remember { mutableStateOf(plan.days.ifEmpty { (1..7).toList() }.toSet()) }
    var after by remember { mutableStateOf(plan.afterCategoryId.orEmpty()) }
    val save = writes()
    val atTime = trigger == "at a time"
    val minute = runCatching { LocalTime.parse(time.trim().padStart(5, '0')) }.getOrNull()?.let { it.hour * 60 + it.minute }
    val ready = label.isNotBlank() && if (atTime) minute != null && days.isNotEmpty() else after.isNotEmpty()

    Sheet(if (plan.id.isEmpty()) "New if-then plan" else "Edit plan", onDismiss) {
        LTextField("I will", label, { label = it.take(200) }, placeholder = "Start DSA at my desk")
        val (tasks, categories) = choices.data ?: (emptyList<Task>() to emptyList<Named>())
        val taskOptions = listOf("" to "No task") + tasks.map { it.id to if (it.goalName.isEmpty()) it.name else "${it.name} · ${it.goalName}" }
        if (taskOptions.any { it.first == taskId }) Choice("Task to start (optional)", taskOptions, taskId) { taskId = it }
        Segmented(listOf("at a time", "after something"), trigger, { trigger = it })
        if (atTime) {
            LTextField("Time (HH:mm)", time, { time = it.take(5) })
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                weekDays.forEachIndexed { i, name ->
                    val on = i + 1 in days
                    Box(
                        Modifier.weight(1f).height(40.dp).background(if (on) Tokens.signal else Tokens.raised, Pill)
                            .clickable { days = if (on) days - (i + 1) else days + (i + 1) },
                        contentAlignment = Alignment.Center,
                    ) { Text(name, style = Type.label.copy(color = if (on) Tokens.onSignal else Tokens.text2)) }
                }
            }
        } else {
            val options = listOf("" to "Choose a category…") + categories.filter { !it.archived || it.id == after }.map { it.id to it.name }
            if (options.any { it.first == after }) Choice("When a timer on this stops", options, after) { after = it }
        }
        Text("This phone reminds you once.", style = Type.bodySmall)
        ErrorNote(save.error ?: choices.error)
        SheetActions("Save", {
            save.run {
                repo.savePlan(
                    plan.copy(
                        label = label.trim(), taskId = taskId.ifEmpty { null }, trigger = if (atTime) "time" else "after",
                        minute = minute.takeIf { atTime }, days = if (atTime) days.sorted() else emptyList(),
                        afterCategoryId = after.ifEmpty { null }.takeIf { !atTime }, active = true,
                    ),
                )
                onSaved()
                onDismiss()
            }
        }, onDismiss, enabled = ready)
    }
}

internal fun newPlan(label: String = "", goalId: String? = null) = IfThen("", label, goalId = goalId, trigger = "time")

@Composable
internal fun PlansCard(repo: DayRepository) {
    val loaded = load(repo, "plans") { repo.ifThens() to repo.choices().second.associate { it.id to it.name } }
    var open by remember { mutableStateOf<IfThen?>(null) }
    val write = writes()
    Card("If-then plans", "+  Plan", { open = newPlan() }) {
        ErrorNote(write.error ?: loaded.error)
        val (plans, names) = loaded.data ?: return@Card
        if (plans.isEmpty()) Text("Decide when you’ll start something, and be reminded.", style = Type.bodySmall)
        plans.forEach { plan ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f).clickable { open = plan }) {
                    Text(plan.label, style = Type.body)
                    Label(planWhen(plan) { names[it] ?: "…" })
                }
                IconTap(Icons.Rounded.Close, "Delete plan: ${plan.label}", { write.run { repo.deletePlan(plan.id) } }, filled = false)
            }
        }
    }
    open?.let { PlanSheet(repo, it) { open = null } }
}

private val marks = listOf("done" to "Done", "partly" to "Partly", "no" to "No")

/** Mark the week's aims, act on what keeps slipping, and see how earlier changes went. */
@Composable
internal fun WeeklyReview(repo: DayRepository, timezone: String, monday: String) {
    val today = Dates.today(timezone)
    val loaded = load(repo, "review-$monday") { repo.week(monday) }
    val write = writes()
    var editing by remember { mutableStateOf<GoalPace?>(null) }
    var moving by remember { mutableStateOf<GoalPace?>(null) }
    var experiment by remember(monday) { mutableStateOf("") }
    ErrorNote(write.error ?: loaded.error)
    val week = loaded.data?.takeIf { it.week == monday } ?: return
    // Aimed goals first: they are what the review is about.
    val goals = week.goals.filter { it.status == "active" || it.aim != null }.sortedBy { it.aim == null }

    Card("Aims") {
        val aimed = aimedMinutes(week.goals)
        val usual = week.usualMinutes
        if (usual != null && aimed > usual) {
            Text("Your aims add up to ${hoursText(aimed)}; a usual week has ${hoursText(usual)} on goals.", style = Type.bodySmall)
        }
        if (goals.isEmpty()) Text("No goals in play.", style = Type.bodySmall)
        goals.forEach { goal ->
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                PaceRow(goal) { editing = goal }
                val aim = goal.aim
                if (aim?.text != null) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        marks.forEach { (value, text) ->
                            LButton(text, { write.run { repo.setAim(goal.goalId, week.week, aim.text, aim.hours, value) } }, variant = if (aim.mark == value) Variant.Primary else Variant.Default)
                        }
                    }
                }
            }
        }
    }

    val slipping = suggestions(week.goals)
    if (slipping.isNotEmpty()) Card("Slipping") {
        slipping.forEach { s ->
            val goal = s.goal
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(s.why, style = Type.body)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    s.lowerTo?.let { lower ->
                        LButton("Lower to ${number(lower)}h", {
                            write.run {
                                repo.setAim(goal.goalId, Dates.addDays(week.week, 7), goal.aim?.text, lower, null)
                                repo.decide("lower_aim", "Aim for ${goal.name} lowered to ${number(lower)}h a week", goal.goalId)
                            }
                        })
                    }
                    LButton("Set a time", { moving = goal })
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    LButton("Pause", {
                        write.run {
                            repo.pauseGoal(goal.goalId)
                            repo.decide("pause", "Paused ${goal.name}", goal.goalId)
                        }
                    })
                    LButton("Keep as is", { write.run { repo.decide("keep", "Kept ${goal.name} as it is", goal.goalId) } }, variant = Variant.Ghost)
                }
            }
        }
    }

    Card("Changes and experiments") {
        week.decisions.forEach { d ->
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(d.text, style = Type.body)
                val times = if (d.beforeMinutes != null && d.sinceMinutes != null) " · ${hoursText(d.beforeMinutes)} a week before, ${hoursText(d.sinceMinutes)} since" else ""
                Label(Dates.short(d.date, today) + times + (d.verdict?.let { if (it == "keep") " · kept" else " · undone" } ?: ""))
                if (d.until != null && d.until <= today && d.verdict == null) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        LButton("It helped, keep it", { write.run { repo.judge(d.id, "keep") } })
                        LButton("Undo it", { write.run { repo.judge(d.id, "undo") } })
                    }
                }
            }
        }
        LTextField("Try something for two weeks (optional)", experiment, { experiment = it.take(300) }, placeholder = "No phone before 11")
        if (experiment.isNotBlank()) {
            LButton("Start today", {
                write.run {
                    repo.decide("experiment", experiment.trim(), until = Dates.addDays(week.week, 21))
                    experiment = ""
                }
            }, Modifier.fillMaxWidth(), variant = Variant.Primary)
        }
    }

    editing?.let { AimSheet(repo, it, week.week) { editing = null } }
    moving?.let { goal ->
        // A move is tried for two weeks, then asked about.
        PlanSheet(repo, newPlan("Work on ${goal.name}", goal.goalId), onSaved = {
            repo.decide("move", "Gave ${goal.name} a set time", goal.goalId, Dates.addDays(week.week, 21))
        }) { moving = null }
    }
}

/** What can be done about a task that keeps being put off. */
@Composable
internal fun AvoidedActions(repo: DayRepository, task: Avoided, today: String) {
    val write = writes()
    var planning by remember { mutableStateOf(false) }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        LButton("Start small today", {
            write.run {
                repo.schedule(task.id, today)
                repo.decide("split", "Put ${task.name} on today to make a first step")
            }
        })
        LButton("Give it a time", { planning = true })
        LButton("Drop", {
            write.run {
                repo.dropTask(task.id)
                repo.decide("drop", "Dropped ${task.name}")
            }
        }, variant = Variant.Ghost)
    }
    ErrorNote(write.error)
    if (planning) PlanSheet(repo, newPlan(task.name).copy(taskId = task.id)) { planning = false }
}

internal fun estimateText(estimate: Estimate): String {
    val percent = (estimate.ratio * 100).roundToInt()
    return "Over ${estimate.samples} timed tasks, you typically spend $percent% of the time you give them."
}
