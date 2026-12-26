package dev.lesfric.feature.reflect.chronicle.ui

import dev.lesfric.core.ui.Fact
import dev.lesfric.core.ui.Prose
import dev.lesfric.core.ui.ViewSheet
import dev.lesfric.core.ui.LocalPhotoSlots
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.DateField
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.LocalPeopleSlots
import dev.lesfric.core.ui.PeopleLink
import dev.lesfric.core.ui.Shape
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.feature.reflect.chronicle.data.ChronicleRepository
import dev.lesfric.feature.reflect.chronicle.data.Entry
import dev.lesfric.feature.reflect.chronicle.data.ResolveResult
import dev.lesfric.feature.reflect.chronicle.domain.dateOf
import dev.lesfric.feature.reflect.chronicle.domain.duration
import dev.lesfric.feature.reflect.chronicle.domain.clock
import dev.lesfric.feature.reflect.chronicle.domain.instantAt
import dev.lesfric.feature.reflect.chronicle.domain.minutesOf
import dev.lesfric.feature.reflect.chronicle.domain.parseClock
import dev.lesfric.core.ui.SearchChoice
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import java.time.Instant
import java.time.ZoneId

internal sealed interface EntryMode {
    data class Create(val start: Instant, val end: Instant) : EntryMode
    data class Edit(val entry: Entry) : EntryMode
    data object Start : EntryMode
    data class Stop(val entry: Entry) : EntryMode
}

/** What the entry should be linked to. */
internal sealed interface TaskChoice {
    data object None : TaskChoice
    data class Existing(val id: String, val name: String) : TaskChoice
    data class New(val name: String, val goalId: String?) : TaskChoice
}

private const val HOUR_MS = 3_600_000L

/** A finished entry opens to be read first. Everything else goes straight to the form. */
@Composable
internal fun EntrySheet(
    repo: ChronicleRepository,
    zone: ZoneId,
    mode: EntryMode,
    onDismiss: () -> Unit,
    onResolved: (ResolveResult) -> Unit = {},
) {
    val finished = (mode as? EntryMode.Edit)?.entry?.takeIf { it.end != null }
    var editing by remember { mutableStateOf(finished == null) }
    if (finished != null && !editing) EntryView(repo, zone, finished, { editing = true }, onDismiss)
    else EntryForm(repo, zone, mode, onDismiss, onResolved)
}

@Composable
private fun EntryView(repo: ChronicleRepository, zone: ZoneId, entry: Entry, onEdit: () -> Unit, onDismiss: () -> Unit) {
    val categories = load(repo, Unit) { repo.categories() }.data.orEmpty()
    val from = Instant.parse(entry.start)
    val to = Instant.parse(entry.end ?: entry.start)
    val categoryName = categories.firstOrNull { it.id == entry.categoryId }?.name
    ViewSheet(entry.title?.takeIf { it.isNotBlank() } ?: entry.task?.name ?: "Time entry", onEdit, onDismiss) {
        Fact("When", dateOf(from, zone) + " · " + clock(minutesOf(from, zone)) + "–" + clock(minutesOf(to, zone)) + " · " + duration(to.toEpochMilli() - from.toEpochMilli()))
        Fact("Task", entry.task?.let { it.name + if (it.goalName.isNotBlank()) " · ${it.goalName}" else "" })
        Fact("Category", categoryName)
        Fact("Focus", entry.focus?.let { "$it%" })
        Prose(if (entry.personIds.isEmpty()) "Notes" else "Interaction summary", entry.description)
        LocalPeopleSlots.current?.Names("With", entry.personIds)
        Fact("Topic", entry.topic)
        Fact("Why", entry.reason)
        if (entry.personIds.isNotEmpty()) LocalPhotoSlots.current?.Photos("interaction", entry.id)
    }
}

/** One form for everything that writes a time entry: logging, editing, starting and stopping. */
@Composable
private fun EntryForm(
    repo: ChronicleRepository,
    zone: ZoneId,
    mode: EntryMode,
    onDismiss: () -> Unit,
    onResolved: (ResolveResult) -> Unit = {},
) {
    val entry = when (mode) {
        is EntryMode.Edit -> mode.entry
        is EntryMode.Stop -> mode.entry
        else -> null
    }
    val running = entry != null && entry.end == null
    val openedAt = remember { Instant.now() }
    val initialStart = (mode as? EntryMode.Create)?.start ?: entry?.let { Instant.parse(it.start) } ?: openedAt
    val initialEnd = (mode as? EntryMode.Create)?.end ?: entry?.end?.let(Instant::parse) ?: openedAt

    var title by remember { mutableStateOf(entry?.title ?: "") }
    var description by remember { mutableStateOf(entry?.description ?: "") }
    var focus by remember { mutableStateOf(entry?.focus?.toString() ?: "") }
    var people by remember {
        mutableStateOf(entry?.let { PeopleLink(it.personIds, it.medium, it.topic, it.reason, it.initiatedBy) } ?: PeopleLink())
    }
    var task by remember {
        mutableStateOf<TaskChoice>(entry?.task?.let { TaskChoice.Existing(it.id, it.name) } ?: TaskChoice.None)
    }
    var categoryId by remember { mutableStateOf(if (entry?.task == null) entry?.categoryId ?: "" else "") }
    var creatingCategory by remember { mutableStateOf(false) }
    var newCategoryName by remember { mutableStateOf("") }
    var complete by remember { mutableStateOf(false) }
    var startDate by remember { mutableStateOf(dateOf(initialStart, zone)) }
    var startTime by remember { mutableStateOf(clock(minutesOf(initialStart, zone))) }
    var endDate by remember { mutableStateOf(dateOf(initialEnd, zone)) }
    var endTime by remember { mutableStateOf(clock(minutesOf(initialEnd, zone))) }
    // Set by "Prev time". Kept whole, because a timer's end has seconds the field doesn't show.
    var prevEnd by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    var splitting by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    // Stopping normally means "now". A timer left on for over a day has to be told when it ended.
    val stale = mode is EntryMode.Stop && openedAt.toEpochMilli() - initialStart.toEpochMilli() > 24 * HOUR_MS
    var endedEarlier by remember { mutableStateOf(stale) }

    val hasStart = mode is EntryMode.Create || mode is EntryMode.Edit
    val hasEnd = mode is EntryMode.Create || (mode is EntryMode.Edit && !running) || (mode is EntryMode.Stop && endedEarlier)

    /** A field that wasn't touched gives back the original instant, so an edit keeps its seconds. */
    fun instant(date: String, time: String, original: String?): Instant? {
        val minutes = parseClock(time) ?: return null
        if (original != null) {
            val o = Instant.parse(original)
            if (dateOf(o, zone) == date && minutesOf(o, zone) == minutes) return o
        }
        return instantAt(date, minutes, zone)
    }

    val given = mode as? EntryMode.Create
    val startAt = instant(startDate, startTime, prevEnd ?: entry?.start ?: given?.start?.toString())
    val endAt = instant(endDate, endTime, entry?.end ?: given?.end?.toString())

    fun run(block: suspend () -> Unit) {
        busy = true
        error = null
        scope.launch {
            try {
                block()
                onDismiss()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = describe(e)
                busy = false
            }
        }
    }

    fun save() {
        if ((hasStart && startAt == null) || (hasEnd && endAt == null)) {
            error = "Write times like 9:30 or 18:05"
            return
        }
        val body = buildJsonObject {
            put("title", JsonPrimitive(title.trim().ifEmpty { null }))
            put("description", JsonPrimitive(description.trim().ifEmpty { null }))
            put("focus", JsonPrimitive(focus.toIntOrNull()))
            when (val t = task) {
                is TaskChoice.New -> putJsonObject("newTask") {
                    put("name", t.name.trim())
                    put("goalId", JsonPrimitive(t.goalId))
                }
                is TaskChoice.Existing -> put("taskId", t.id)
                TaskChoice.None -> {
                    put("taskId", JsonPrimitive(null as String?))
                    put("categoryId", JsonPrimitive(categoryId.ifEmpty { null }))
                }
            }
            // A new task without a goal leaves the category to the entry.
            (task as? TaskChoice.New)?.takeIf { it.goalId == null }?.let { put("categoryId", JsonPrimitive(categoryId.ifEmpty { null })) }
            put("personIds", JsonArray(people.personIds.map(::JsonPrimitive)))
            put("medium", JsonPrimitive(people.medium))
            put("initiatedBy", JsonArray(people.initiatedBy.filter { it == "me" || it in people.personIds }.map(::JsonPrimitive)))
            put("topic", JsonPrimitive(people.topic))
            put("reason", JsonPrimitive(people.reason))
            if (complete && task != TaskChoice.None && mode != EntryMode.Start) put("completeTask", true)
            if (hasStart) put("start", startAt.toString())
            when {
                mode is EntryMode.Stop -> if (endedEarlier) put("at", endAt.toString())
                hasEnd -> put("end", endAt.toString())
            }
        }
        run {
            when (mode) {
                is EntryMode.Create -> repo.createEntry(body)
                is EntryMode.Edit -> repo.updateEntry(mode.entry.id, body)
                EntryMode.Start -> repo.startTimer(body)
                is EntryMode.Stop -> repo.stopTimer(body)
            }
        }
    }

    val heading = when (mode) {
        is EntryMode.Create -> "New time entry"
        is EntryMode.Edit -> if (running) "Running timer" else "Edit time entry"
        EntryMode.Start -> "Start a timer"
        is EntryMode.Stop -> "Stop the timer"
    }

    if (splitting && entry != null) {
        SplitSheet(repo, zone, entry, onBack = { splitting = false }, onDone = onDismiss)
        return
    }

    Sheet(heading, onDismiss) {
        if (stale) Text("This timer has been running for more than a day. When did the work actually end?", style = Type.bodySmall)
        if (entry != null && !running && entry.overlaps && mode is EntryMode.Edit) {
            Column(
                Modifier.fillMaxWidth().border(1.dp, Tokens.warn, Shape).padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text("This overlaps another entry. Keeping this one trims the others around it.", style = Type.bodySmall.copy(color = Tokens.text))
                LButton("Keep this one", { run { onResolved(repo.resolveOverlaps(entry.id)) } }, enabled = !busy)
            }
        }
        LTextField(if (task == TaskChoice.None) "What did you work on?" else "Title (optional)", title, { title = it })
        TaskPicker(repo, task) { task = it }
        if (task == TaskChoice.None || (task as? TaskChoice.New)?.goalId == null && task is TaskChoice.New) {
            val categories = load(repo, Unit) { repo.categories() }.data.orEmpty()
                .filter { !it.archived || it.id == categoryId }
            val options = listOf("" to "No category") + categories.map { it.id to it.name } + ("new" to "+  New category")
            if (options.any { it.first == categoryId }) {
                SearchChoice("Category", options.filter { it.first != "new" }, categoryId, createLabel = "New category", onCreate = { newCategoryName = it; creatingCategory = true }) { categoryId = it }
            }
        }
        if (hasStart) {
            DateField("Starts", startDate) { if (it != null) startDate = it }
            LTextField("Start time", startTime, { startTime = it }, placeholder = "09:00")
        }
        if (mode is EntryMode.Create || (mode is EntryMode.Edit && running)) {
            val lastEnd = load(repo, startDate) { repo.entries(startDate, startDate) }.data.orEmpty()
                .mapNotNull { e -> e.end?.let(Instant::parse) }
                .filter { dateOf(it, zone) == startDate }
                .maxOrNull()
            if (lastEnd != null) {
                LButton("Prev time · ${clock(minutesOf(lastEnd, zone))}", {
                    prevEnd = lastEnd.toString()
                    startTime = clock(minutesOf(lastEnd, zone))
                    error = null
                    // An end that is now before the start moves along with it.
                    if (!running && (endAt == null || endAt <= lastEnd)) {
                        val to = minOf(lastEnd.plusSeconds(1800), Instant.now())
                        endDate = dateOf(to, zone)
                        endTime = clock(minutesOf(to, zone))
                    }
                })
            }
        }
        if (hasEnd) {
            DateField("Ends", endDate) { if (it != null) endDate = it }
            LTextField("End time", endTime, { endTime = it }, placeholder = "10:30")
        }
        val from = if (hasStart) startAt else initialStart
        if (hasEnd && from != null && endAt != null && endAt > from) {
            val length = endAt.toEpochMilli() - from.toEpochMilli()
            Text(
                duration(length) + if (length > 12 * HOUR_MS) " · that’s a long one, check the times" else "",
                style = Type.mono.copy(color = if (length > 12 * HOUR_MS) Tokens.warn else Tokens.text2),
            )
        }
        if (mode is EntryMode.Stop && !endedEarlier) {
            LButton("It actually ended earlier", { endedEarlier = true }, variant = Variant.Ghost)
        }
        // Pictures of a timed entry belong to the interaction it is, once it has people and is saved.
        if (entry != null && entry.personIds.isNotEmpty()) LocalPhotoSlots.current?.Photos("interaction", entry.id)
        LocalPeopleSlots.current?.EntryFields(people) { people = it }
        LTextField("Focus % (optional)", focus, { typed -> focus = typed.filter(Char::isDigit).take(3).let { if ((it.toIntOrNull() ?: 0) > 100) "100" else it } })
        LTextField(
            if (people.personIds.isEmpty()) "Notes (optional)" else "Interaction summary (optional)",
            description, { description = it }, singleLine = false, minLines = 2,
        )
        if (task != TaskChoice.None && mode != EntryMode.Start && (mode is EntryMode.Stop || !running)) {
            val existing = entry?.task
            if (existing != null && existing.status == "completed" && (task as? TaskChoice.Existing)?.id == existing.id) {
                Text("This task is already completed.", style = Type.bodySmall)
            } else {
                Row(Modifier.fillMaxWidth().clickable { complete = !complete }, verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(complete, { complete = it })
                    Text("Complete the task with this entry", style = Type.body)
                }
            }
        }
        if (creatingCategory) CategorySheet(repo, null, onSaved = { categoryId = it.id }, initialName = newCategoryName) { creatingCategory = false }
        ErrorNote(error)
        val valid = !busy && (task as? TaskChoice.New)?.name?.isBlank() != true
        SheetActions(
            when (mode) {
                EntryMode.Start -> "Start"
                is EntryMode.Stop -> "Stop and save"
                else -> "Save"
            },
            { save() }, onDismiss, enabled = valid,
        )
        if (mode is EntryMode.Stop) {
            LButton("Discard timer", { run { repo.discardTimer() } }, Modifier.fillMaxWidth(), variant = Variant.Ghost, enabled = !busy)
        }
        if (mode is EntryMode.Edit) {
            LButton("Split entry", { splitting = true }, Modifier.fillMaxWidth(), variant = Variant.Ghost, enabled = !busy)
            LButton(
                when {
                    confirmDelete -> "Tap again to delete for good"
                    running -> "Discard timer"
                    else -> "Delete entry"
                },
                {
                    if (!confirmDelete) confirmDelete = true
                    else run { if (running) repo.discardTimer() else repo.deleteEntry(mode.entry.id) }
                },
                Modifier.fillMaxWidth(),
                variant = if (confirmDelete) Variant.Danger else Variant.Ghost,
                enabled = !busy,
            )
        }
    }
}

/** Cuts one entry in two. It starts out halfway through. */
@Composable
private fun SplitSheet(repo: ChronicleRepository, zone: ZoneId, entry: Entry, onBack: () -> Unit, onDone: () -> Unit) {
    val start = remember(entry.id) { Instant.parse(entry.start) }
    val end = remember(entry.id) { entry.end?.let(Instant::parse) ?: Instant.now() }
    val middle = remember(entry.id) { Instant.ofEpochSecond((start.epochSecond + end.epochSecond) / 2 / 60 * 60) }
    var date by remember { mutableStateOf(dateOf(middle, zone)) }
    var time by remember { mutableStateOf(clock(minutesOf(middle, zone))) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    val at = parseClock(time)?.let { instantAt(date, it, zone) }?.takeIf { it > start && it < end }
    fun label(instant: Instant) = clock(minutesOf(instant, zone))
    val until = if (entry.end == null) "now" else label(end)

    Sheet("Split entry", onBack) {
        if (dateOf(start, zone) != dateOf(end, zone)) DateField("Split on", date) { if (it != null) date = it }
        LTextField("Split at", time, { time = it }, placeholder = "10:00")
        if (at != null) {
            val first = duration(at.toEpochMilli() - start.toEpochMilli())
            val second = duration(end.toEpochMilli() - at.toEpochMilli())
            Text("${label(start)} – ${label(at)} ($first), then ${label(at)} – $until ($second)", style = Type.mono.copy(color = Tokens.text2))
        } else {
            Text("Pick a time between ${label(start)} and $until", style = Type.bodySmall.copy(color = Tokens.warn))
        }
        ErrorNote(error)
        SheetActions(
            "Split",
            {
                val cut = at ?: return@SheetActions
                busy = true
                scope.launch {
                    try {
                        repo.splitEntry(entry.id, cut.toString())
                        onDone()
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        error = describe(e)
                        busy = false
                    }
                }
            },
            onBack, enabled = !busy && at != null,
        )
    }
}

/** Picks the task for a time entry. Only tasks that aren't completed are offered. */
@Composable
private fun TaskPicker(repo: ChronicleRepository, value: TaskChoice, onChange: (TaskChoice) -> Unit) {
    var open by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    val goals = load(repo, "goals") { repo.goals() }.data.orEmpty()
    fun choose(next: TaskChoice) {
        onChange(next)
        open = false
        query = ""
    }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Label("Task")
        Row(
            Modifier.fillMaxWidth().heightIn(min = 48.dp).border(1.dp, Tokens.lineStrong, Shape)
                .clickable { open = !open }.semantics { contentDescription = "Choose task" }.padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                when (value) {
                    TaskChoice.None -> "No task"
                    is TaskChoice.Existing -> value.name
                    is TaskChoice.New -> "New task"
                },
                style = Type.body.copy(color = if (value == TaskChoice.None) Tokens.text3 else Tokens.text),
                modifier = Modifier.weight(1f),
            )
            Icon(Icons.Rounded.KeyboardArrowDown, null, tint = Tokens.text2)
        }
        if (open) {
            val tasks = load(repo, "open-tasks") { repo.openTasks() }
            val needle = query.trim()
            val shown = tasks.data.orEmpty().filter {
                needle.isEmpty() || it.name.contains(needle, true) || it.goalName.contains(needle, true)
            }
            Column(
                Modifier.fillMaxWidth().background(Tokens.surface, Shape).border(1.dp, Tokens.line, Shape).padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                LTextField("Search open tasks", query, { query = it })
                Column(Modifier.heightIn(max = 240.dp).verticalScroll(rememberScrollState())) {
                    if (needle.isEmpty()) PickRow("No task", null) { choose(TaskChoice.None) }
                    shown.forEach { t -> PickRow(t.name, t.goalName.ifEmpty { "No goal" }) { choose(TaskChoice.Existing(t.id, t.name)) } }
                    if (tasks.data != null && shown.isEmpty() && needle.isNotEmpty()) {
                        Text("No open task matches.", style = Type.bodySmall, modifier = Modifier.padding(10.dp))
                    }
                }
                ErrorNote(tasks.error)
                LButton(
                    if (needle.isEmpty()) "+  Create a new task" else "+  Create “$needle” as a new task",
                    { choose(TaskChoice.New(needle, null)) },
                )
            }
        }
    }
    if (value is TaskChoice.New) {
        LTextField("New task", value.name, { onChange(value.copy(name = it)) })
        val options = listOf("" to "No goal") + goals.map { it.id to it.name }
        val scope = androidx.compose.runtime.rememberCoroutineScope()
        SearchChoice("In goal", options, value.goalId.orEmpty(), createLabel = "New goal", onCreate = { typed ->
            if (typed.isNotBlank()) scope.launch { runCatching { repo.createGoal(typed) }.onSuccess { onChange(value.copy(goalId = it.id)) } }
        }) { onChange(value.copy(goalId = it.ifEmpty { null })) }
    }
}

@Composable
private fun PickRow(name: String, detail: String?, onClick: () -> Unit) {
    Column(Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable(onClick = onClick).padding(horizontal = 10.dp, vertical = 8.dp), verticalArrangement = Arrangement.Center) {
        Text(name, style = Type.body)
        if (detail != null) Text(detail, style = Type.label)
    }
}

/** The editor for one existing time entry, for features that only know its id and a day it covers. */
@Composable
fun EntryEditor(repo: ChronicleRepository, timezone: String, id: String, date: String, onDismiss: () -> Unit) {
    val loaded = load(repo, id) { repo.entries(date, date) }
    val entries = loaded.data
    if (entries != null) {
        val entry = entries.firstOrNull { it.id == id }
        if (entry != null) {
            EntrySheet(repo, remember(timezone) { ZoneId.of(timezone) }, EntryMode.Edit(entry), onDismiss)
        } else {
            LaunchedEffect(Unit) { onDismiss() }
        }
    } else {
        loaded.error?.let { message -> Sheet("Time entry", onDismiss) { ErrorNote(message) } }
    }
}
