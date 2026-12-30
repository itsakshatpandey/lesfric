package dev.lesfric.feature.reflect.day

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.width
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.ConfirmDialog
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import dev.lesfric.core.ui.unsaved
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.ZoneId
import androidx.compose.foundation.Canvas
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

/** How many regulars are shown around you. Anyone else is found by searching. */
private const val SKY = 14

/** The people worth a place around you: those seen most come first. */
private fun around(week: WeekReview, focused: String?): List<WeekPerson> {
    val wanted = (picksOf(week).map { it.id } + week.previous.map { it.id } + listOfNotNull(focused)).toSet()
    val known = week.people.filter { it.timesSeen > 0 || it.seen || it.id in wanted }
        .sortedWith(compareByDescending<WeekPerson> { it.timesSeen }.thenBy { it.name })
    val regulars = known.take(SKY).map { it.id }.toSet()
    return known.filter { it.id in regulars || it.id in wanted }
}

/** A pick that isn't in the week yet, as far as it can be told before the server works it out. */
private fun newTarget(week: WeekReview, kind: String, id: String, minutes: Int?): WeekTarget {
    val choice = (if (kind == "category") week.categories else week.goals).firstOrNull { it.id == id }
    val person = week.people.firstOrNull { it.id == id }
    return WeekTarget(
        kind, id, choice?.name ?: person?.name ?: "Time with people", minutes ?: 0, minutes ?: 0,
        week.previous.firstOrNull { it.id == id }?.lines.orEmpty().map { it.copy(done = false) },
        trackedMinutes = choice?.trackedMinutes ?: person?.minutes ?: 0,
        focusedMinutes = choice?.focusedMinutes ?: person?.minutes ?: 0,
    )
}

/** This week: what it is for, picked on the goal trees and among the people around. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun PlanContent(repo: DayRepository, timezone: String, startTimer: @Composable (TaskRef) -> Unit, onDone: () -> Unit) {
    val today = Dates.today(timezone)
    val loaded = load(repo, "week-$today") { repo.week(today) }
    val timers = load(repo, "running-$today", fresh = true) { repo.runningGoals(today) }
    ErrorNote(loaded.error)
    val week = loaded.data ?: return
    var chosen by remember { mutableStateOf(listOf<String>()) }
    var selected by remember { mutableStateOf<String?>(null) }
    var query by remember { mutableStateOf("") }
    var focus by remember { mutableStateOf<Pair<String, Long>?>(null) }
    var swap by remember { mutableStateOf<WeekChoice?>(null) }
    val picks = picksOf(week)
    val open = picks.firstOrNull { it.id == selected }
    val together = picks.firstOrNull { it.kind == "people" }

    fun add(kind: String, id: String, minutes: Int?) {
        repo.setTargetSoon(week.week, newTarget(week, kind, id, minutes))
        selected = id
    }
    /** Picks it, opens it if it is picked already, and drops it if it is open. */
    fun toggle(kind: String, id: String, minutes: Int?) {
        val pick = picks.firstOrNull { it.id == id }
        when {
            pick == null -> add(kind, id, minutes)
            selected == id -> {
                repo.dropTargetSoon(week.week, pick)
                selected = null
            }
            else -> selected = id
        }
    }
    fun tapGoal(goal: WeekChoice) {
        if (goal.blockedBy != null && picks.none { it.id == goal.id }) swap = goal
        else toggle("goal", goal.id, goal.suggestedMinutes)
    }
    fun tapYou() {
        if (together != null) selected = "people"
        else add("people", "people", maxOf(60, ((week.peopleTime.usualMinutes ?: 0) / 30.0).roundToInt() * 30))
    }
    fun choose(id: String) {
        query = ""
        focus = id to System.currentTimeMillis()
        val goal = week.goals.firstOrNull { it.id == id }
        when {
            picks.any { it.id == id } -> selected = id
            goal != null -> {
                chosen = emptyList()
                tapGoal(goal)
            }
            else -> add("person", id, null)
        }
    }

    LTextField("Search", query, { query = it }, placeholder = "Find a goal or person")
    if (query.isNotBlank()) {
        val wanted = query.trim()
        val found = week.goals.filter { it.name.contains(wanted, true) }.take(6).map { Triple(it.id, it.name, "goal") } +
            week.people.filter { it.name.contains(wanted, true) }.take(5).map { Triple(it.id, it.name, "person") }
        Column(Modifier.fillMaxWidth().card().padding(8.dp)) {
            if (found.isEmpty()) Text("Nothing found", style = Type.bodySmall, modifier = Modifier.padding(8.dp))
            found.forEach { (id, name, what) ->
                Row(Modifier.fillMaxWidth().clickable { choose(id) }.padding(horizontal = 8.dp, vertical = 10.dp)) {
                    Text(name, style = Type.body, modifier = Modifier.weight(1f))
                    Label(what)
                }
            }
        }
    }

    val categories = week.categories.sortedByDescending { it.usualMinutes ?: 0 }
    val planning = (week.written.map { it.categoryId } + picks.map { it.id }).toSet()
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (categories.isNotEmpty()) CategoryTile("Everything", "all goals", 0f, chosen.isEmpty()) { chosen = emptyList() }
        categories.forEach { c ->
            val target = picks.firstOrNull { it.id == c.id }
            val of = target?.minutes ?: c.usualMinutes ?: 0
            val done = target?.focusedMinutes ?: c.focusedMinutes
            CategoryTile(
                c.name,
                when {
                    target != null -> "${hoursText(done)} of ${hoursText(of)}"
                    of > 0 -> "usually ${hoursText(of)}"
                    done > 0 -> "${hoursText(done)} so far"
                    else -> "no time yet"
                },
                done / maxOf(1, of).toFloat(), c.id in chosen, planned = c.id in planning,
            ) { chosen = if (c.id in chosen) chosen - c.id else chosen + c.id }
        }
        CategoryTile(
            "With people",
            together?.let { "${hoursText(it.focusedMinutes)} of ${hoursText(it.minutes)}" } ?: "set time",
            together?.let { it.focusedMinutes / maxOf(1, it.minutes).toFloat() } ?: 0f, false, onClick = ::tapYou,
        )
    }

    WrittenPlans(repo, week, chosen) { c ->
        if (picks.any { it.id == c.id }) selected = c.id else add("category", c.id, c.suggestedMinutes)
    }

    val goals = remember(week.goals, chosen) { if (chosen.isEmpty()) week.goals else week.goals.filter { it.categoryId in chosen } }
    val focused = focus?.first
    val people = remember(week, focused) { around(week, focused) }
    WeekGraph(
        week, goals, people, selected, height = 440,
        onGoal = ::tapGoal,
        onPerson = { toggle("person", it.id, null) },
        running = timers.data.orEmpty(),
        focus = focus,
        onYou = ::tapYou,
        onHold = { repo.setTargetSoon(week.week, it.copy(main = !it.main)) },
    )
    if (goals.isEmpty()) Text("No goals here. Add some in Commit.", style = Type.bodySmall)
    open?.let { target ->
        PickPanel(repo, week, target, startTimer) { selected = null }
    }

    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        picks.forEach { t ->
            Chip(
                (if (t.main) "♛ " else "") + t.name + if (t.kind != "person") " · ${hoursText(t.minutes)}" else "",
                selected == t.id, id = t.id,
            ) {
                chosen = emptyList()
                selected = t.id
                focus = t.id to System.currentTimeMillis()
            }
        }
        week.previous.forEach { p ->
            Chip("+ ${p.name}" + (p.minutes?.let { " · ${hoursText(it)}" } ?: ""), false) { add(p.kind, p.id, p.minutes) }
        }
    }
    if (picks.isEmpty() && week.previous.isEmpty()) Text("Tap a goal or a person to pick them for this week.", style = Type.bodySmall)
    val usual = week.usualMinutes
    Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(horizontal = 6.dp)) {
        Text(
            "${hoursText(week.total.targetMinutes)} planned" +
                (usual?.let { ", usual week ${hoursText(it)}" } ?: "") +
                (week.usualShare?.let { ", you usually reach $it%" } ?: ""),
            style = Type.bodySmall,
        )
        Meter(week.total.targetMinutes / maxOf(1, usual ?: week.total.targetMinutes).toFloat())
    }
    if (picks.isNotEmpty()) LButton("⚡  Lock in week", onDone, Modifier.fillMaxWidth(), variant = Variant.Primary)

    swap?.let { goal ->
        val (above, below) = inTheWay(week, goal.id)
        ConfirmDialog(
            "${goal.name} can’t be picked as well", { swap = null },
            confirm = {
                LButton("Pick this instead", {
                    (above + below).forEach { repo.dropTargetSoon(week.week, it) }
                    add("goal", goal.id, goal.suggestedMinutes)
                    swap = null
                }, variant = Variant.Primary)
            },
        ) {
            Text(
                above.firstOrNull()?.let { "It is part of ${it.name}, which is picked" }
                    ?: "Already picked below it: ${below.joinToString { it.name }}",
                style = Type.body,
            )
        }
    }

    ChangeLog(week, timezone)
    if (week.offers.isNotEmpty()) Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Falling behind", style = Type.heading)
        Offers(repo, week)
    }
    RemindersCard(repo, today)
}

/** A category to look at: how its time stands this week, and whether it is planned. */
@Composable
private fun CategoryTile(name: String, about: String, share: Float, on: Boolean, planned: Boolean = false, onClick: () -> Unit) {
    val ink = if (on) Tokens.onSignal else Tokens.text
    Column(
        Modifier.width(138.dp).clip(RoundedCornerShape(16.dp)).background(if (on) Tokens.signal else Tokens.surface)
            .border(1.dp, if (on) Tokens.signal else Tokens.line, RoundedCornerShape(16.dp))
            .clickable(onClick = onClick).padding(horizontal = 14.dp, vertical = 11.dp),
        verticalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(name, style = Type.bodySmall.copy(color = ink, fontWeight = Type.strong), maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
            if (planned) Box(Modifier.size(6.dp).background(Night.plan, CircleShape))
        }
        Text(about, style = Type.label.copy(color = ink.copy(alpha = 0.65f)), maxLines = 1)
        Box(Modifier.fillMaxWidth().height(3.dp).background(ink.copy(alpha = 0.12f), Pill)) {
            if (share > 0f) Box(Modifier.fillMaxWidth(share.coerceAtMost(1f)).height(3.dp).background(Night.done, Pill))
        }
    }
}

@Composable
private fun Chip(text: String, on: Boolean, id: String = "", onClick: () -> Unit) {
    Box(
        Modifier.unsaved(id).background(if (on) Tokens.signal else Tokens.raised, Pill).clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 9.dp),
    ) { Text(text, style = Type.label.copy(color = if (on) Tokens.onSignal else Tokens.text)) }
}

@Composable
private fun Meter(share: Float) {
    Box(Modifier.fillMaxWidth().height(4.dp).background(Tokens.raised, Pill)) {
        if (share > 0f) Box(Modifier.fillMaxWidth(share.coerceAtMost(1f)).height(4.dp).background(if (share > 1f) Tokens.warn else Tokens.signal, Pill))
    }
}

/** One pick: its time, what to do, and the buttons for it. */
@Composable
private fun PickPanel(repo: DayRepository, week: WeekReview, target: WeekTarget, startTimer: @Composable (TaskRef) -> Unit, onClose: () -> Unit) {
    var text by remember(target.id) { mutableStateOf("") }
    fun change(to: WeekTarget) = repo.setTargetSoon(week.week, to)
    val choice = (if (target.kind == "category") week.categories else week.goals).firstOrNull { it.id == target.id }
    val person = week.people.firstOrNull { it.id == target.id }
    Column(Modifier.fillMaxWidth().unsaved(target.id).card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(target.name, style = Type.heading, modifier = Modifier.weight(1f))
            IconTap(Icons.Rounded.Close, "Close", onClose, filled = false)
        }
        if (target.kind == "person") {
            Text(
                (if (person?.seen == true) "Seen this week." else "Not seen yet this week.") +
                    if (person != null && !person.seen && overdue(person)) " It has been ${person.daysSince} days; usually ${person.usualGapDays}." else "",
                style = Type.bodySmall,
            )
        } else {
            Dial(target.id, target.minutes) { change(target.copy(minutes = it)) }
            val usual = choice?.usualMinutes ?: week.peopleTime.usualMinutes.takeIf { target.kind == "people" }
            Text(
                "${hoursText(target.focusedMinutes)} done" +
                    (usual?.let { " · usually ${hoursText(it)}" } ?: "") +
                    (if (target.shortWeeks >= 2) " · short ${target.shortWeeks} weeks running" else ""),
                style = Type.bodySmall,
            )
        }
        if (target.kind != "people") {
            Label("What I want to do")
            target.lines.forEachIndexed { index, line ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Row(
                        Modifier.weight(1f).clickable {
                            change(target.copy(lines = target.lines.mapIndexed { i, l -> if (i == index) l.copy(done = !l.done) else l }))
                        }.padding(vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text(if (line.done) "☑" else "☐", style = Type.body)
                        Text(line.text, style = Type.body)
                    }
                    IconTap(Icons.Rounded.Close, "Remove: ${line.text}", { change(target.copy(lines = target.lines.filterIndexed { i, _ -> i != index })) }, filled = false)
                }
            }
            if (target.lines.size < 20) {
                LTextField("Add a line", text, { text = it.take(200) }, placeholder = if (target.kind == "person") "Ask about the interview" else "Lecture 4")
                if (text.isNotBlank()) LButton("Add", {
                    change(target.copy(lines = target.lines + TargetLine(text.trim())))
                    text = ""
                })
            }
        }
        choice?.task?.let { task ->
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                startTimer(task)
                Text(task.name, style = Type.bodySmall)
            }
        }
        if (target.kind != "people") {
            LButton(if (target.main) "♛  Main this week" else "Make it the main one", { change(target.copy(main = !target.main)) }, variant = if (target.main) Variant.Primary else Variant.Default)
        }
        LButton("Remove from the week", {
            repo.dropTargetSoon(week.week, target)
            onClose()
        }, variant = Variant.Ghost)
    }
}

/** One turn of the dial. Longer targets go round again. */
private const val TURN = 20 * 60
private const val STEP = 30

/** Hours in half-hour steps: drag round the ring, or use the buttons. */
@Composable
private fun Dial(id: String, minutes: Int, onSet: (Int) -> Unit) {
    var draft by remember(id) { mutableStateOf<Int?>(null) }
    // What was set stays up until it comes back saved.
    LaunchedEffect(minutes) { draft = null }
    val saved by rememberUpdatedState(minutes)
    val send by rememberUpdatedState(onSet)
    val value = draft ?: minutes
    fun limit(m: Float) = ((m / STEP).roundToInt() * STEP).coerceIn(STEP, 10_080)
    fun set(m: Int) {
        val to = m.coerceIn(STEP, 10_080)
        draft = to.takeIf { it != saved }
        if (to != saved) send(to)
    }
    val latest by rememberUpdatedState(value)
    val measurer = rememberTextMeasurer()
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceEvenly) {
        LButton("−", { set(value - STEP) })
        Canvas(
            Modifier.size(160.dp).semantics { contentDescription = "Time this week: ${hoursText(value)}" }
                .pointerInput(id) {
                    awaitEachGesture {
                        val down = awaitFirstDown()
                        down.consume()
                        fun angle(p: Offset) = atan2(p.y - size.height / 2f, p.x - size.width / 2f)
                        var last = angle(down.position)
                        var turned = latest.toFloat()
                        while (true) {
                            val change = awaitPointerEvent().changes.first()
                            if (!change.pressed) break
                            val now = angle(change.position)
                            var by = now - last
                            if (by > PI) by -= (PI * 2).toFloat()
                            if (by < -PI) by += (PI * 2).toFloat()
                            last = now
                            turned = (turned + by / (PI * 2).toFloat() * TURN).coerceIn(STEP.toFloat(), 10_080f)
                            draft = limit(turned)
                            change.consume()
                        }
                        set(limit(turned))
                    }
                },
        ) {
            val unit = size.width / 160f
            val r = 62 * unit
            val lap = (value % TURN).let { if (it == 0) TURN else it }
            val end = lap.toFloat() / TURN * PI * 2 - PI / 2
            drawCircle(Tokens.raised, r, center, style = Stroke(9 * unit))
            drawArc(Tokens.signal, -90f, 360f * lap / TURN, false, center - Offset(r, r), androidx.compose.ui.geometry.Size(r * 2, r * 2), style = Stroke(9 * unit, cap = StrokeCap.Round))
            drawCircle(Tokens.signal, 11 * unit, center + Offset((cos(end) * r).toFloat(), (sin(end) * r).toFloat()))
            drawContext.canvas.save()
            drawContext.transform.scale(unit, unit, center)
            words(measurer, hoursText(value), center.x, center.y, 22f, Tokens.text, 100f * unit)
            drawContext.canvas.restore()
        }
        LButton("+", { set(value + STEP) })
    }
}

private fun timeOf(c: WeekChoice) = listOfNotNull(
    "${hoursText(c.trackedMinutes)} so far".takeIf { c.trackedMinutes > 0 },
    c.usualMinutes?.takeIf { it > 0 }?.let { "usually ${hoursText(it)}" },
).joinToString(", ")

/** One category's plan. It saves itself shortly after the typing stops. */
@Composable
private fun WrittenCard(
    repo: DayRepository,
    week: String,
    category: WeekChoice,
    saved: String,
    before: String?,
    hours: String?,
    onHours: () -> Unit,
) {
    var text by remember(week, category.id) { mutableStateOf(saved) }
    var sent by remember(week, category.id) { mutableStateOf(saved) }
    fun save() {
        if (text.trim() == sent.trim()) return
        sent = text
        repo.writePlanSoon(week, category.id, category.name, text.trim())
    }
    val latest by rememberUpdatedState(::save)
    // A newer copy from elsewhere is taken up, as long as nothing has been typed over the old one.
    LaunchedEffect(saved) {
        if (text == sent) {
            text = saved
            sent = saved
        }
    }
    LaunchedEffect(text) {
        delay(900)
        latest()
    }
    // Leaving the screen saves what was typed last.
    DisposableEffect(week, category.id) { onDispose { latest() } }
    Column(Modifier.unsaved(category.id), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(category.name, style = Type.body, modifier = Modifier.weight(1f))
            Label(timeOf(category))
        }
        LTextField("Plan for ${category.name}", text, { text = it.take(5000) }, placeholder = "What do you want to do here this week?", singleLine = false, minLines = 3)
        if (before != null && text.isEmpty()) {
            Text(before, style = Type.bodySmall)
            LButton("Use last week’s", { text = before })
        }
        LButton(hours?.let { "Hours: $it" } ?: "Set hours", onHours, variant = Variant.Ghost)
    }
}

/** A box for each category chosen above, and for each one that already has words. */
@Composable
private fun WrittenPlans(repo: DayRepository, week: WeekReview, chosen: List<String>, onHours: (WeekChoice) -> Unit) {
    val now = week.written.associate { it.categoryId to it.text }
    val before = week.writtenBefore.associate { it.categoryId to it.text }
    // A box stays once it is there, even if its text is cleared.
    val first = remember(week.week) { now.keys + before.keys }
    val open = week.categories.filter { it.id in first && it.id !in chosen } +
        chosen.mapNotNull { id -> week.categories.firstOrNull { it.id == id } }
    if (open.isEmpty()) return
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        open.forEach { c ->
            androidx.compose.runtime.key(c.id) {
                val target = picksOf(week).firstOrNull { it.id == c.id }
                WrittenCard(repo, week.week, c, now[c.id].orEmpty(), before[c.id], target?.let { hoursText(it.minutes) }) { onHours(c) }
            }
        }
    }
}

/** The plan as first made, then what each later day moved. */
@Composable
private fun ChangeLog(week: WeekReview, timezone: String) {
    val zone = ZoneId.of(timezone)
    val today = Dates.today(timezone)
    val days = changeLog(week.targets) { Dates.short(Instant.parse(it).atZone(zone).toLocalDate().toString(), today) }
    if (days.isEmpty()) return
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("Change log", style = Type.heading)
        days.forEachIndexed { i, (day, entries) ->
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(if (i == 0) "$day, the plan" else day, style = Type.label)
                entries.forEach { (name, line) ->
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(name, style = Type.body, modifier = Modifier.weight(1f))
                        Label(line)
                    }
                }
            }
        }
    }
}
