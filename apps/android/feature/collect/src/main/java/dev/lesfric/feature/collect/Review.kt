package dev.lesfric.feature.collect

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.ui.SearchChoice
import dev.lesfric.core.ui.SheetActions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.LocalPeopleSlots
import dev.lesfric.core.ui.Segmented
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

/**
 * Drafts of every device, side by side on a calendar. Nothing is merged: where two devices
 * overlap, approving one leaves the other only the time the first didn't take.
 */
@Composable
internal fun ReviewTab(day: Day, date: LocalDate, choices: Choices, act: Act) {
    val edits = remember(date) { mutableStateListOf<Edit>() }
    val drafts = applyEdits(day.drafts, edits)
    val names = day.devices.associate { it.id to it.name }
    var picked by remember(date) { mutableStateOf<String?>(null) }

    @Composable
    fun card(draft: Draft, done: () -> Unit = {}) {
        DraftCard(
            date, draft, choices,
            rivals = rivals(drafts, draft).map { "${names[it.deviceId] ?: "another device"}: ${it.label} ${clock(it.from)} – ${clock(it.to)}" },
            joinable = nextOnDevice(drafts, draft) != null,
            edit = { edits.add(it) },
            act = { change ->
                done()
                act(change)
            },
        )
    }

    var linking by remember(date) { mutableStateOf<Entry?>(null) }
    val chosen = Lane("Entries", day.entries.map { entry ->
        CalendarBlock(entry.start, entry.end ?: System.currentTimeMillis(), entry.label, BlockKind.Chosen) { linking = entry }
    })
    val devices = day.devices.map { device ->
        Lane(device.name, drafts.filter { it.deviceId == device.id }.map {
            CalendarBlock(it.from, it.to, it.label, BlockKind.Open) { picked = it.key }
        })
    }
    DeviceSummary(day, drafts)
    DayCalendar(date, (listOf(chosen) + devices).filter { it.blocks.isNotEmpty() })
    if (day.entries.isNotEmpty()) Label("Tap an entry to link it to a task.")
    linking?.let { entry -> key(entry.id) { TaskSheet(date, entry, choices, act) { linking = null } } }
    drafts.firstOrNull { it.key == picked }?.let { draft ->
        Sheet(draft.label, { picked = null }) { card(draft) { picked = null } }
    }

    if (drafts.isEmpty()) Text("Nothing to review.", style = Type.bodySmall)
    val clear = drafts.filter { rivals(drafts, it).isEmpty() && it.existing.isEmpty() }
    if (clear.size > 1) {
        LButton(
            "Approve ${clear.size} without overlaps",
            { act { clear.forEach { Collect.approve(it, it.title, it.categoryId, it.focus) } } },
            Modifier.fillMaxWidth(), variant = Variant.Primary,
        )
    }
    val byDevice = drafts.groupBy { it.deviceId }
    byDevice.forEach { (id, list) ->
        if (byDevice.size > 1) Text("${names[id] ?: "Another device"} · ${list.size}", style = Type.heading)
        list.forEach { draft -> key(date, draft.key, draft.end) { card(draft) } }
    }

    if (day.discarded.isNotEmpty()) {
        Text("Discarded", style = Type.heading)
        day.discarded.forEach { item ->
            Row(Modifier.fillMaxWidth().card().padding(14.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("${clock(item.start)} – ${clock(item.end)}", style = Type.mono, modifier = Modifier.weight(1f))
                LButton("Restore", { act { Collect.restore(item.id) } })
            }
        }
    }
    if (day.leftovers.isNotEmpty()) {
        Label("Too short to be a draft: " + day.leftovers.joinToString { "${it.label} ${span(it.seconds)}" })
    }
}

/** Puts an entry that is already logged on a task. */
@Composable
private fun TaskSheet(date: LocalDate, entry: Entry, choices: Choices, act: Act, dismiss: () -> Unit) {
    // Null until the server has said which task it is on now.
    var before by remember { mutableStateOf<String?>(null) }
    var taskId by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(entry.id) {
        withContext(Dispatchers.IO) { runCatching { Collect.entryTask(date, entry.id).orEmpty() } }
            .onSuccess {
                before = it
                taskId = it
            }
            .onFailure { error = it.displayMessage() }
    }
    Sheet(entry.label, dismiss) {
        if (before == null) Text(error ?: "Loading…", style = Type.bodySmall)
        else SearchChoice("Task", choices.tasksWith(taskId), taskId) { taskId = it }
        SheetActions(
            "Save",
            {
                dismiss()
                act { Collect.linkTask(entry.id, taskId.ifEmpty { null }) }
            },
            dismiss,
            enabled = before != null && taskId != before,
        )
    }
}

/** Every device that reports, and where its time of the day is: to review, running, or already decided. */
@Composable
private fun DeviceSummary(day: Day, drafts: List<Draft>) {
    if (day.devices.isEmpty()) return
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        day.devices.forEach { device ->
            val count = drafts.count { it.deviceId == device.id }
            val running = day.lives.firstOrNull { it.deviceId == device.id }
            val tracked = day.tracked.any { it.deviceId == device.id && it.blocks.isNotEmpty() }
            val state = listOfNotNull(
                "$count to review".takeIf { count > 0 },
                running?.let { "${it.label} still running since ${clock(it.since)}" },
            ).ifEmpty { listOf(if (tracked) "nothing left: approved, discarded or too short" else "nothing on this day") }
            Column {
                Text(device.name, style = Type.name)
                Label(state.joinToString(" · ") + if (device.upTo > 0) " · heard up to ${clock(device.upTo)}" else "")
            }
        }
    }
}

/** The moment `HH:mm` names inside a stretch, which may run past midnight. */
private fun momentIn(draft: Draft, date: LocalDate, text: String): Long? {
    val time = runCatching { LocalTime.parse(text.trim().padStart(5, '0')) }.getOrNull() ?: return null
    return listOf(date, date.plusDays(1))
        .map { it.atTime(time).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli() }
        .firstOrNull { it > draft.from && it < draft.to }
}

@Composable
private fun DraftCard(
    date: LocalDate,
    draft: Draft,
    choices: Choices,
    rivals: List<String>,
    joinable: Boolean,
    edit: (Edit) -> Unit,
    act: Act,
) {
    var panel by rememberSaveable { mutableStateOf("") }
    var title by rememberSaveable { mutableStateOf(draft.title.orEmpty()) }
    var categoryId by rememberSaveable { mutableStateOf(draft.categoryId.orEmpty()) }
    var taskId by rememberSaveable { mutableStateOf(draft.taskId.orEmpty()) }
    // Follows what counts as distraction, until it is typed over.
    var typed by rememberSaveable { mutableStateOf<String?>(null) }
    var people by remember { mutableStateOf(emptyList<String>()) }
    var call by rememberSaveable { mutableStateOf(draft.isCall) }
    var summary by rememberSaveable { mutableStateOf("") }
    var splitAt by rememberSaveable { mutableStateOf("") }
    val focus = typed?.toIntOrNull()?.coerceIn(0, 100) ?: draft.focus

    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Column(Modifier.weight(1f)) {
                Text(draft.label, style = Type.name)
                Label("${clock(draft.from)} – ${clock(draft.to)} · ${draft.devices.joinToString()}")
            }
            Text(length((draft.to - draft.from) / 1000), style = Type.heading)
        }
        Text(
            listOfNotNull(
                "$focus% focus",
                if (taskId.isEmpty()) choices.categories.nameOf(categoryId) else choices.tasks.nameOf(taskId),
                "not mapped".takeIf { draft.unmapped },
            ).joinToString(" · "),
            style = Type.bodySmall,
        )
        DistractionChoice(draft.detours) { excluded ->
            act { Collect.allow(draft.deviceId, draft.start, draft.end, excluded) }
        }
        if (rivals.isNotEmpty()) {
            Text("Overlaps ${rivals.joinToString()}. Approve the one you were really doing; the other keeps the rest.", style = Type.bodySmall)
        }
        if (draft.existing.isNotEmpty()) Text("You already have ${draft.existingNames.joinToString()}", style = Type.bodySmall)

        if (panel == "change") {
            LTextField("Title", title, { title = it.take(300) }, placeholder = draft.label)
            SearchChoice("Task", choices.tasksWith(taskId), taskId) { taskId = it }
            if (taskId.isEmpty()) Choice("Category", choices.categories.withNone("No category"), categoryId) { categoryId = it }
            LTextField("Focus %", typed ?: draft.focus.toString(), { typed = it.filter(Char::isDigit).take(3) })
            LocalPeopleSlots.current?.Picker("With (optional)", people) { people = it }
            if (joinable) LButton("Join with the next", { edit(Edit.Join(draft.key)) }, Modifier.fillMaxWidth())
            LTextField("Split at (HH:mm)", splitAt, { splitAt = it.take(5) }, placeholder = clock((draft.from + draft.to) / 2))
            val at = momentIn(draft, date, splitAt)
            LButton("Split", { at?.let { edit(Edit.Split(draft.key, it)) } }, Modifier.fillMaxWidth(), enabled = at != null)
        }
        if (panel == "talk") {
            Text("No time entry is made. These minutes count as a distraction in what you were doing around them.", style = Type.bodySmall)
            LocalPeopleSlots.current?.Picker("With", people) { people = it }
            Segmented(listOf("text", "call"), if (call) "call" else "text", { call = it == "call" })
            LTextField("What about (optional)", summary, { summary = it.take(5000) })
            LButton(
                "Save interaction",
                { act { Collect.interaction(draft, people, if (call) "call" else "text", summary) } },
                Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = people.isNotEmpty(),
            )
        }

        LButton(
            if (draft.existing.isEmpty()) "Approve" else "Add in free time",
            { act { Collect.approve(draft.copy(taskId = taskId.ifEmpty { null }), title.trim().ifEmpty { null }, categoryId.ifEmpty { null }, focus, people) } },
            Modifier.fillMaxWidth(), variant = Variant.Primary,
        )
        if (draft.existing.isNotEmpty()) {
            LButton(
                "Add all, trim my entries",
                { act { Collect.approve(draft.copy(taskId = taskId.ifEmpty { null }), title.trim().ifEmpty { null }, categoryId.ifEmpty { null }, focus, people, trimEntries = true) } },
                Modifier.fillMaxWidth(),
            )
            LButton("Count distractions on my entry", { act { Collect.applyFocus(date, draft.existing) } }, Modifier.fillMaxWidth())
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            LButton(if (panel == "change") "Close" else "Change", { panel = if (panel == "change") "" else "change" }, Modifier.weight(1f))
            LButton("Discard", { act { Collect.discard(draft) } }, Modifier.weight(1f), variant = Variant.Ghost)
        }
        LButton(if (panel == "talk") "Close" else "Interaction only", { panel = if (panel == "talk") "" else "talk" }, Modifier.fillMaxWidth())
    }
}
