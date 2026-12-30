package dev.lesfric.feature.reflect.day

import androidx.compose.foundation.Canvas
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.sp
import dev.lesfric.core.ui.unsaved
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
import androidx.compose.ui.unit.Dp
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
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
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
private fun Bar(share: Float, height: Dp = 6.dp) {
    Box(Modifier.fillMaxWidth().height(height).background(Tokens.raised, Pill)) {
        if (share > 0) Box(Modifier.fillMaxWidth(share).height(height).background(Tokens.signal, Pill))
    }
}

private fun share(t: WeekTarget) = (percent(t.focusedMinutes, t.minutes) / 100f).coerceIn(0f, 1f)

internal fun initials(name: String) = name.split(' ').filter { it.isNotEmpty() }.take(2).joinToString("") { it.take(1) }.uppercase()

/** How many picks are listed on the card before the rest are only counted. */
private const val LISTED = 5

/** One line for the week: filled as far as the targets are met, with a mark at where today is. */
@Composable
private fun WeekLine(done: Int?, gone: Float) {
    val fill = Tokens.signal
    val track = Tokens.raised
    val mark = Tokens.warn
    val gap = Tokens.surface
    Canvas(
        Modifier.fillMaxWidth().height(16.dp)
            .semantics { contentDescription = (done?.let { "$it% done, " } ?: "") + "${(gone * 100).roundToInt()}% of the week gone" },
    ) {
        val thick = 8.dp.toPx()
        val top = (size.height - thick) / 2
        val round = CornerRadius(thick / 2)
        drawRoundRect(track, Offset(0f, top), Size(size.width, thick), round)
        val width = size.width * ((done ?: 0) / 100f).coerceIn(0f, 1f)
        if (width > 0f) drawRoundRect(fill, Offset(0f, top), Size(width, thick), round)
        val x = (size.width * gone).coerceIn(3.dp.toPx(), size.width - 3.dp.toPx())
        drawRoundRect(gap, Offset(x - 3.5.dp.toPx(), 0f), Size(7.dp.toPx(), size.height), CornerRadius(3.5.dp.toPx()))
        drawRoundRect(mark, Offset(x - 1.5.dp.toPx(), 0f), Size(3.dp.toPx(), size.height), CornerRadius(1.5.dp.toPx()))
    }
}

/** The week's picks against the week's days, under today's header. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun WeekBanner(repo: DayRepository, today: String, onPlan: () -> Unit, onReview: (String) -> Unit) {
    val loaded = load(repo, "week-$today") { repo.week(today) }
    ErrorNote(loaded.error)
    val week = loaded.data ?: return
    val picks = picksOf(week)
    val timed = picks.filter { it.kind == "goal" || it.kind == "category" }
    val people = picks.filter { it.kind == "person" }
    val listed = timed + picks.filter { it.kind == "people" }
    val total = week.total
    Column(Modifier.fillMaxWidth().card().padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Column(Modifier.fillMaxWidth().clickable(onClick = onPlan), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row {
                Label("This week", Modifier.weight(1f), color = Tokens.text)
                Label(if (week.day == 7) "Last day" else "Day ${week.day} of 7")
            }
            if (picks.isEmpty()) Text("Set up this week’s targets  ›", style = Type.body)
            if (total.targetMinutes > 0) Row(verticalAlignment = Alignment.Bottom) {
                Text("${percent(total.countedMinutes, total.targetMinutes)}", style = Type.title.copy(fontSize = 52.sp, lineHeight = 52.sp))
                Text("%", style = Type.heading.copy(color = Tokens.text2), modifier = Modifier.padding(start = 2.dp, bottom = 6.dp))
                Column(Modifier.weight(1f).padding(bottom = 6.dp), horizontalAlignment = Alignment.End) {
                    Text("${hoursText(total.countedMinutes)} of ${hoursText(total.targetMinutes)}", style = Type.bodySmall)
                    if (total.unplannedMinutes > 0) Text("${hoursText(total.unplannedMinutes)} unplanned", style = Type.bodySmall)
                }
            }
            val done = if (total.targetMinutes > 0) percent(total.countedMinutes, total.targetMinutes) else null
            // The days gone and the hours of today, out of the seven.
            val gone = (week.day - 1 + java.time.LocalTime.now().toSecondOfDay() / 86_400f) / 7f
            WeekLine(done, gone.coerceIn(0f, 1f))
            if (done != null) {
                val behind = (gone * 100).roundToInt() - done
                Text(
                    when {
                        done >= 100 -> "All of it done"
                        kotlin.math.abs(behind) <= 3 -> "On pace"
                        behind > 0 -> "$behind% behind the week"
                        else -> "${-behind}% ahead of the week"
                    },
                    style = Type.label,
                )
            }
            listed.take(LISTED).forEach { t ->
                Column(Modifier.unsaved(t.id), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(
                            if (t.main) "${t.name} ✦" else t.name,
                            style = if (t.main) Type.bodySmall.copy(color = Tokens.text, fontWeight = Type.strong) else Type.bodySmall.copy(color = Tokens.text),
                            maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f),
                        )
                        Text("${hoursText(t.focusedMinutes)} / ${hoursText(t.minutes)}", style = Type.mono)
                    }
                    Bar(share(t), 2.dp)
                }
            }
            if (listed.size > LISTED) Text("and ${listed.size - LISTED} more", style = Type.bodySmall)
            if (people.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                people.forEach { t ->
                    val seen = week.people.firstOrNull { it.id == t.id }?.seen == true
                    Box(
                        Modifier.size(32.dp).background(if (seen) Tokens.signal else Tokens.surface, CircleShape)
                            .border(1.dp, if (seen) Tokens.signal else Tokens.lineStrong, CircleShape)
                            .semantics { contentDescription = "${t.name}: ${if (seen) "seen" else "not seen yet"}" },
                        contentAlignment = Alignment.Center,
                    ) { Text(initials(t.name), style = Type.label.copy(color = if (seen) Tokens.onSignal else Tokens.text2)) }
                }
            }
        }
        Offers(repo, week)
        Box(Modifier.fillMaxWidth().height(1.dp).background(Tokens.line))
        Row(Modifier.fillMaxWidth()) {
            Text("Plan", style = Type.label.copy(color = Tokens.text2), modifier = Modifier.clickable(onClick = onPlan).padding(vertical = 6.dp))
            Spacer(Modifier.weight(1f))
            Text(
                if (week.last.pending) "●  Review last week" else "Review last week",
                style = Type.label.copy(color = if (week.last.pending) Tokens.text else Tokens.text2),
                modifier = Modifier.clickable { onReview(week.last.week) }.padding(vertical = 6.dp),
            )
        }
    }
}

/** What has fallen behind, each with a one-tap reminder for tomorrow. */
@Composable
internal fun Offers(repo: DayRepository, week: WeekReview) {
    var other by remember { mutableStateOf<IfThen?>(null) }
    week.offers.forEach { offer ->
        val person = offer.kind == "person"
        val plan = IfThen(
            "", if (person) "Make time for ${offer.name}" else "Work on ${offer.name}", offer.taskId,
            offer.id.takeIf { offer.kind == "goal" }, "time", offer.usualMinute ?: (19 * 60),
            listOf(LocalDate.parse(offer.date).dayOfWeek.value), until = offer.date,
        )
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                (if (person) "You haven’t seen ${offer.name} yet"
                else "${offer.name} is at ${hoursText(offer.focusedMinutes)} of ${hoursText(offer.targetMinutes)}") +
                    (offer.usualMinute?.let { " · you usually start around ${clockOfMinute(it)}" } ?: ""),
                style = Type.bodySmall,
            )
            offer.usualMinute?.let { at ->
                LButton("Remind me tomorrow at ${clockOfMinute(at)}", { repo.savePlanSoon(plan) }, variant = Variant.Primary)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                LButton("Another time", { other = plan })
                LButton("Ignore", { repo.dismissOfferSoon(week.week, offer) }, variant = Variant.Ghost)
            }
        }
    }
    other?.let { PlanSheet(repo, it) { other = null } }
}

/** A target's lines, each ticked off with a tap. */
@Composable
internal fun Lines(repo: DayRepository, week: String, target: WeekTarget) {
    target.lines.forEachIndexed { index, line ->
        Row(
            Modifier.fillMaxWidth().clickable {
                repo.setTargetSoon(week, target.copy(lines = target.lines.mapIndexed { i, l -> if (i == index) l.copy(done = !l.done) else l }))
            }.padding(vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(if (line.done) "☑" else "☐", style = Type.body)
            Text(line.text, style = Type.body)
        }
    }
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
internal fun PlanSheet(repo: DayRepository, plan: IfThen, onDismiss: () -> Unit) {
    val choices = load(repo, "choices") { repo.choices() }
    var label by remember { mutableStateOf(plan.label) }
    var taskId by remember { mutableStateOf(plan.taskId.orEmpty()) }
    var trigger by remember { mutableStateOf(if (plan.trigger == "after") "after something" else "at a time") }
    var time by remember { mutableStateOf(clockOfMinute(plan.minute ?: (19 * 60))) }
    var days by remember { mutableStateOf(plan.days.ifEmpty { (1..7).toList() }.toSet()) }
    var after by remember { mutableStateOf(plan.afterCategoryId.orEmpty()) }
    val atTime = trigger == "at a time"
    val minute = runCatching { LocalTime.parse(time.trim().padStart(5, '0')) }.getOrNull()?.let { it.hour * 60 + it.minute }
    val ready = label.isNotBlank() && if (atTime) minute != null && days.isNotEmpty() else after.isNotEmpty()

    Sheet(if (plan.id.isEmpty()) "New reminder" else "Edit reminder", onDismiss) {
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
        ErrorNote(choices.error)
        SheetActions("Save", {
            repo.savePlanSoon(
                plan.copy(
                    label = label.trim(), taskId = taskId.ifEmpty { null }, trigger = if (atTime) "time" else "after",
                    minute = minute.takeIf { atTime }, days = if (atTime) days.sorted() else emptyList(),
                    afterCategoryId = after.ifEmpty { null }.takeIf { !atTime }, active = true,
                ),
            )
            onDismiss()
        }, onDismiss, enabled = ready)
    }
}

internal fun newPlan(label: String = "", goalId: String? = null) = IfThen("", label, goalId = goalId, trigger = "time")

/** The reminders that are set, so that any of them can be changed or removed. */
@Composable
internal fun RemindersCard(repo: DayRepository, today: String) {
    val loaded = load(repo, "plans") { repo.ifThens() to repo.choices().second.associate { it.id to it.name } }
    var open by remember { mutableStateOf<IfThen?>(null) }
    val write = writes()
    ErrorNote(write.error ?: loaded.error)
    val (plans, names) = loaded.data ?: return
    val live = plans.filter { it.until == null || it.until >= today }
    if (live.isEmpty()) return
    Card("Reminders") {
        live.forEach { plan ->
            Row(Modifier.unsaved(plan.id), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f).clickable { open = plan }) {
                    Text(plan.label, style = Type.body)
                    Label(planWhen(plan) { names[it] ?: "…" } + (plan.until?.let { " · until ${Dates.short(it, today)}" } ?: ""))
                }
                IconTap(Icons.Rounded.Close, "Delete reminder: ${plan.label}", { repo.deletePlanSoon(plan) }, filled = false)
            }
        }
    }
    open?.let { PlanSheet(repo, it) { open = null } }
}

/**
 * A week that was aimed at something: played back on the graph, then each target against what
 * happened, then what the week's records say. Ends with closing it.
 */
@Composable
internal fun WeeklyReview(
    repo: DayRepository,
    timezone: String,
    monday: String,
    /** What was felt about each person in the week. */
    about: Map<String, List<String>>,
    focus: @Composable () -> Unit,
    letter: @Composable () -> Unit,
    feelings: @Composable () -> Unit,
    onFinished: () -> Unit,
) {
    val today = Dates.today(timezone)
    val zone = remember(timezone) { ZoneId.of(timezone) }
    val loaded = load(repo, "review-$monday") { repo.week(monday) }
    val lost = load(repo, "lost-$monday") { repo.distractions(monday, Dates.addDays(monday, 6)) }
    val write = writes()
    ErrorNote(write.error ?: loaded.error ?: lost.error)
    val week = loaded.data?.takeIf { it.week == monday }
    fun dayOf(iso: String) = Dates.short(Instant.parse(iso).atZone(zone).toLocalDate().toString(), today)
    if (week != null) {
        WeekReplay(repo, week, today, thisWeek = mondayOf(today))
        TargetResults(repo, week, ::dayOf)
        WrittenResults(week)
    }
    focus()
    letter()
    if (week != null) PeopleResults(repo, week, about)

    val apps = lost.data.orEmpty().take(8)
    if (apps.isNotEmpty()) Card("Distractions") {
        apps.forEach {
            Row {
                Text(it.label, style = Type.body, modifier = Modifier.weight(1f))
                Text(hoursText(it.minutes), style = Type.mono)
            }
        }
    }
    feelings()

    // A week can be closed once it is over.
    if (Dates.addDays(monday, 6) < today) {
        LButton("Finish review and plan this week", {
            write.run {
                repo.finishReview(monday)
                onFinished()
            }
        }, Modifier.fillMaxWidth(), variant = Variant.Primary)
    }
}

/** The week's written plans next to the time each category got. */
@Composable
private fun WrittenResults(week: WeekReview) {
    val rows = week.written.mapNotNull { w -> week.categories.firstOrNull { it.id == w.categoryId }?.let { it to w.text } }
    if (rows.isEmpty()) return
    Card("What you planned") {
        rows.forEach { (category, text) ->
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Label(category.name + " · " + if (category.trackedMinutes > 0) "${hoursText(category.trackedMinutes)} tracked" else "nothing tracked")
                Text(text, style = Type.body)
            }
        }
    }
}

/** What can be done about a task that keeps being put off. */
@Composable
internal fun AvoidedActions(repo: DayRepository, task: Avoided, today: String) {
    var planning by remember { mutableStateOf(false) }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        LButton("Start small today", { repo.scheduleSoon(TaskInfo(task.id, task.name, "one_off", "not_started"), today) })
        LButton("Give it a time", { planning = true })
        LButton("Drop", { repo.dropTaskSoon(task.id, task.name) }, variant = Variant.Ghost)
    }
    if (planning) PlanSheet(repo, newPlan(task.name).copy(taskId = task.id)) { planning = false }
}

internal fun estimateText(estimate: Estimate): String {
    val percent = (estimate.ratio * 100).roundToInt()
    return "Over ${estimate.samples} timed tasks, you typically spend $percent% of the time you give them."
}
