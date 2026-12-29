package dev.lesfric.feature.reflect.day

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
import androidx.compose.ui.text.input.KeyboardType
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

private fun initials(name: String) = name.split(' ').filter { it.isNotEmpty() }.take(2).joinToString("") { it.take(1) }.uppercase()

/** How many picks are listed on the card before the rest are only counted. */
private const val LISTED = 5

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
            // A bar for each day: those gone are filled, and half of today's.
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                for (i in 1..7) Box(Modifier.weight(1f).height(3.dp).background(Tokens.raised, Pill)) {
                    val filled = if (i < week.day) 1f else if (i == week.day) 0.5f else 0f
                    if (filled > 0f) Box(Modifier.fillMaxWidth(filled).height(3.dp).background(Tokens.signal, Pill))
                }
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
            listed.take(LISTED).forEach { t ->
                Column(Modifier.unsaved(t.id), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(
                            if (t.main) "${t.name} ✦" else t.name,
                            style = if (t.main) Type.bodySmall.copy(color = Tokens.text, fontWeight = Type.heading.fontWeight) else Type.bodySmall.copy(color = Tokens.text),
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
private fun Offers(repo: DayRepository, week: WeekReview) {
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

/** A pick that isn't in the week yet, as far as it can be told before the server works it out. */
private fun newTarget(kind: String, choice: WeekChoice?, id: String, name: String) = WeekTarget(
    kind, id, name, 0, 0, trackedMinutes = choice?.trackedMinutes ?: 0, focusedMinutes = choice?.focusedMinutes ?: 0,
)

/** What can still be picked: goals under one another, then categories and people. */
private fun options(week: WeekReview): List<Pair<WeekTarget, String>> {
    val taken = picksOf(week).map { it.id }.toSet()
    val known = week.goals.map { it.id }.toSet()
    val below = week.goals.groupBy { g -> g.parentId?.takeIf { it in known } }
    fun under(parent: String?, depth: Int): List<Pair<WeekTarget, String>> = below[parent].orEmpty()
        .sortedBy { it.name.lowercase() }
        .flatMap { g ->
            val own = if (g.id in taken) emptyList()
            else listOf(newTarget("goal", g, g.id, g.name) to "\u00A0\u00A0\u00A0\u00A0".repeat(depth.coerceAtMost(5)) + g.name)
            own + under(g.id, depth + 1)
        }
    val categories = week.categories.filter { it.id !in taken }.map { newTarget("category", it, it.id, it.name) to "All of ${it.name}" }
    val people = week.people.filter { it.id !in taken }.sortedByDescending { it.timesSeen }
        .map { newTarget("person", null, it.id, it.name) to "${it.name} (person)" }
    val together = if ("people" in taken) emptyList() else listOf(newTarget("people", null, "people", "Time with people") to "Time with people")
    return under(null, 0) + categories + together + people
}

/** A new pick when [target] is null, else its hours, what to get done and whether it is the main one. */
@Composable
private fun TargetSheet(repo: DayRepository, week: WeekReview, target: WeekTarget?, onDismiss: () -> Unit) {
    var chosen by remember { mutableStateOf(target?.id.orEmpty()) }
    var hours by remember { mutableStateOf(target?.takeIf { it.minutes > 0 }?.let { number(it.minutes / 60.0) }.orEmpty()) }
    var lines by remember { mutableStateOf(target?.lines.orEmpty().joinToString("\n") { it.text }) }
    var main by remember { mutableStateOf(target?.main == true) }
    val offered = if (target == null) options(week) else emptyList()
    val pick = target ?: offered.firstOrNull { it.first.id == chosen }?.first
    val person = pick?.kind == "person"
    val minutes = hours.trim().toDoubleOrNull()?.let { (it * 60).roundToInt() }?.takeIf { it in 15..10_080 }
    Sheet(target?.let { "This week: ${it.name}" } ?: "Add to the week", onDismiss) {
        if (target == null) {
            val blocked = week.goals.filter { it.blockedBy != null }.map { it.id }.toSet()
            Choice("What", listOf("" to "Choose…") + offered.map { it.first.id to it.second }, chosen, blocked) { id ->
                chosen = id
                // Its usual hours, to start from.
                val choice = (week.goals + week.categories).firstOrNull { it.id == id }
                if (choice != null) hours = number(choice.suggestedMinutes / 60.0)
            }
            if (blocked.isNotEmpty()) Text("Goals above or below a picked one are greyed out.", style = Type.bodySmall)
        }
        if (!person) LTextField("Hours this week", hours, { hours = it.take(5) }, keyboardType = KeyboardType.Decimal)
        LTextField("What to get done (optional, a line each)", lines, { lines = it.take(2000) }, singleLine = false, minLines = 2)
        LButton(if (main) "✦  The week’s main one" else "Make it the main one", { main = !main }, variant = if (main) Variant.Primary else Variant.Default)
        SheetActions("Save", {
            val next = pick!!.copy(minutes = if (person) 0 else minutes!!, lines = linesOf(lines, pick.lines), main = main)
            repo.setTargetSoon(week.week, if (target == null) next.copy(firstMinutes = next.minutes) else next)
            onDismiss()
        }, onDismiss, enabled = pick != null && (person || minutes != null))
    }
}

/** A target's lines, each ticked off with a tap. */
@Composable
private fun Lines(repo: DayRepository, week: String, target: WeekTarget) {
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

/** The week's picks, with adding, changing and dropping them. */
@Composable
private fun TargetsCard(repo: DayRepository, week: WeekReview) {
    var adding by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf<WeekTarget?>(null) }
    val targets = picksOf(week)
    Card("Targets", "+  Add", { adding = true }) {
        if (targets.isEmpty()) Text("Pick what this week is for, and how long each should get.", style = Type.bodySmall)
        val usual = week.usualMinutes
        if (usual != null && week.total.targetMinutes > usual) {
            Text("Your targets add up to ${hoursText(week.total.targetMinutes)}; a usual week has ${hoursText(usual)} on goals.", style = Type.bodySmall)
        }
        week.usualShare?.let { Text("You usually reach $it% of a target.", style = Type.bodySmall) }
        targets.forEach { t ->
            Column(Modifier.unsaved(t.id), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(if (t.main) "${t.name} ✦" else t.name, style = Type.body, modifier = Modifier.weight(1f))
                    if (t.kind != "person") Text("${hoursText(t.focusedMinutes)} of ${hoursText(t.minutes)}", style = Type.mono)
                }
                if (t.kind != "person") Bar(share(t), 2.dp)
                Lines(repo, week.week, t)
                if (t.shortWeeks >= 2) Label("Short ${t.shortWeeks} weeks running")
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    LButton("Edit", { editing = t })
                    LButton("Drop", { repo.dropTargetSoon(week.week, t) }, variant = Variant.Ghost)
                }
            }
        }
        if (week.previous.isNotEmpty()) {
            fun keep(p: PreviousTarget) = repo.setTargetSoon(
                week.week,
                WeekTarget(p.kind, p.id, p.name, p.minutes ?: 0, p.minutes ?: 0, p.lines.map { it.copy(done = false) }, trackedMinutes = 0, focusedMinutes = 0),
            )
            Label("From last week")
            week.previous.forEach { p ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(p.name + (p.minutes?.let { " · ${hoursText(it)}" } ?: ""), style = Type.body, modifier = Modifier.weight(1f))
                    LButton("Keep", { keep(p) })
                }
            }
            if (week.previous.size > 1) LButton("Keep all", { week.previous.forEach(::keep) }, Modifier.fillMaxWidth())
        }
    }
    if (adding) TargetSheet(repo, week, null) { adding = false }
    editing?.let { TargetSheet(repo, week, it) { editing = null } }
}

/** Where the week's time went, goal by goal, each under the one it belongs to. */
@Composable
private fun TimeTreeCard(week: WeekReview) {
    val spent = week.goals.filter { it.trackedMinutes > 0 }
    if (spent.isEmpty()) return
    val ids = spent.map { it.id }.toSet()
    val below = spent.groupBy { g -> g.parentId?.takeIf { it in ids } }
    fun under(parent: String?, depth: Int): List<Pair<WeekChoice, Int>> = below[parent].orEmpty()
        .sortedByDescending { it.trackedMinutes }
        .flatMap { listOf(it to depth) + under(it.id, depth + 1) }
    val most = spent.maxOf { it.trackedMinutes }
    Card("Where the time went") {
        under(null, 0).forEach { (goal, depth) ->
            Column(Modifier.padding(start = (depth * 14).coerceAtMost(56).dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(goal.name, style = Type.body, modifier = Modifier.weight(1f))
                    Text(hoursText(goal.trackedMinutes), style = Type.mono)
                }
                Bar(goal.trackedMinutes.toFloat() / most, 2.dp)
            }
        }
    }
}

/** This week: what it is for, and where its time is going. */
@Composable
internal fun PlanContent(repo: DayRepository, timezone: String) {
    val today = Dates.today(timezone)
    val loaded = load(repo, "week-$today") { repo.week(today) }
    ErrorNote(loaded.error)
    val week = loaded.data ?: return
    if (week.offers.isNotEmpty()) Card("Falling behind") { Offers(repo, week) }
    TargetsCard(repo, week)
    TimeTreeCard(week)
    RemindersCard(repo, today)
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
private fun RemindersCard(repo: DayRepository, today: String) {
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
 * A week that was aimed at something: each target against what happened, where the time went,
 * what was lost to distractions, thought about and changed. Ends with closing it.
 */
@Composable
internal fun WeeklyReview(
    repo: DayRepository,
    timezone: String,
    monday: String,
    /** After the time: the parts that come from the week's records. */
    records: @Composable () -> Unit,
    onFinished: () -> Unit,
) {
    val today = Dates.today(timezone)
    val zone = remember(timezone) { ZoneId.of(timezone) }
    val loaded = load(repo, "review-$monday") { repo.week(monday) }
    val lost = load(repo, "lost-$monday") { repo.distractions(monday, Dates.addDays(monday, 6)) }
    val write = writes()
    ErrorNote(write.error ?: loaded.error ?: lost.error)
    val week = loaded.data?.takeIf { it.week == monday } ?: return
    fun dayOf(iso: String) = Dates.short(Instant.parse(iso).atZone(zone).toLocalDate().toString(), today)

    Card("Targets") {
        val total = week.total
        if (week.targets.isEmpty()) Text("No targets were set this week.", style = Type.bodySmall)
        if (total.targetMinutes > 0) {
            Text("${percent(total.countedMinutes, total.targetMinutes)}%: ${hoursText(total.countedMinutes)} focused of ${hoursText(total.targetMinutes)}", style = Type.bodySmall)
        }
        week.targets.forEach { t ->
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(t.name, style = Type.body, modifier = Modifier.weight(1f))
                    if (t.kind != "person") Text(if (t.dropped) "dropped" else "${percent(t.focusedMinutes, t.firstMinutes)}% of first", style = Type.mono)
                }
                if (t.kind != "person") {
                    val ended = if (!t.dropped && t.minutes != t.firstMinutes) ", ended at ${hoursText(t.minutes)}" else ""
                    Label("${hoursText(t.focusedMinutes)} focused, ${hoursText(t.trackedMinutes)} tracked · set ${hoursText(t.firstMinutes)}$ended")
                }
                changeLines(t, ::dayOf).forEach { Label(it) }
                if (!t.dropped) Lines(repo, week.week, t)
            }
        }
    }
    if (week.written.isNotEmpty()) Card("What you planned") {
        week.written.forEach { w ->
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Label(week.categories.firstOrNull { it.id == w.categoryId }?.name ?: "Plan")
                Text(w.text, style = Type.body)
            }
        }
    }
    TimeTreeCard(week)

    val apps = lost.data.orEmpty().take(8)
    if (apps.isNotEmpty()) Card("Distractions") {
        apps.forEach {
            Row {
                Text(it.label, style = Type.body, modifier = Modifier.weight(1f))
                Text(hoursText(it.minutes), style = Type.mono)
            }
        }
    }

    records()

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
