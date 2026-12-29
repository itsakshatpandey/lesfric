package dev.lesfric.feature.reflect.chronicle.ui

import dev.lesfric.feature.reflect.chronicle.domain.isStale
import dev.lesfric.core.network.Remembered
import dev.lesfric.core.network.isNew
import dev.lesfric.feature.reflect.chronicle.data.EntryTask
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
import androidx.compose.material.icons.rounded.Check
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
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.add
import kotlinx.serialization.json.putJsonArray
import dev.lesfric.feature.reflect.chronicle.domain.ownCategory
import java.math.BigDecimal
import java.math.RoundingMode
import kotlin.math.abs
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

/** A task ticked for the entry. */
internal data class Picked(val id: String, val name: String, val goalId: String?, val categoryId: String?)

internal data class NewTask(val name: String, val goalId: String?)

private const val NEW = "new"

/** What the entry should be linked to: any number of existing tasks, and maybe a new one. */
internal data class TaskChoice(
    val tasks: List<Picked> = emptyList(),
    val newTask: NewTask? = null,
    /** Multipliers as typed, by task id or [NEW]. A blank one takes an equal part of the rest. */
    val multipliers: Map<String, String> = emptyMap(),
) {
    val isEmpty: Boolean get() = tasks.isEmpty() && newTask == null

    /** The id and name of everything chosen, in the order it is sent. */
    val named: List<Pair<String, String>>
        get() = tasks.map { it.id to it.name } +
            listOfNotNull(newTask?.let { NEW to it.name.ifBlank { "New task" } })

    /** Whether the entry chooses a category: some task, or the lack of one, leaves it open. */
    val takesCategory: Boolean
        get() = isEmpty || tasks.any { it.goalId == null && it.categoryId == null } ||
            (newTask != null && newTask.goalId == null)

    /** The multipliers no longer mean anything once the tasks change. */
    fun with(tasks: List<Picked> = this.tasks, newTask: NewTask? = this.newTask): TaskChoice {
        val same = tasks.map { it.id } == this.tasks.map { it.id } && (newTask == null) == (this.newTask == null)
        return copy(tasks = tasks, newTask = newTask, multipliers = if (same) multipliers else emptyMap())
    }

    /** What each task gets, in order, or null for equal parts; or else what is wrong. */
    fun shares(): Pair<List<Double>?, String?> {
        val typed = named.map { multipliers[it.first]?.trim().orEmpty() }
        if (typed.size < 2 || typed.all { it.isEmpty() }) return null to null
        val given = typed.map { if (it.isEmpty()) null else it.toDoubleOrNull() ?: -1.0 }
        if (given.any { it != null && !(it > 0 && it <= 1) }) return null to "Each multiplier has to be more than 0 and at most 1."
        val sum = given.sumOf { it ?: 0.0 }
        val blanks = given.count { it == null }
        if (blanks > 0 && sum >= 1) return null to "Nothing is left for the blank ones."
        if (blanks == 0 && abs(sum - 1) > 0.01) return null to "The multipliers add up to ${tidy(sum)}, not 1."
        val shares = given.map { it ?: ((1 - sum) / blanks) }
        val total = shares.sum()
        return shares.map { it / total } to null
    }
}

private fun tidy(value: Double): String = BigDecimal.valueOf(value).setScale(3, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString()

private fun choiceOf(entry: Entry?) = TaskChoice(
    tasks = entry?.tasks.orEmpty().map { Picked(it.id, it.name, it.goalId, it.categoryId) },
    multipliers = if (entry?.customShares == true) entry.tasks.associate { it.id to tidy(it.share) } else emptyMap(),
)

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
    ViewSheet(entry.title?.takeIf { it.isNotBlank() } ?: entry.tasks.joinToString(", ") { it.name }.ifEmpty { "Time entry" }, onEdit, onDismiss) {
        Fact("When", dateOf(from, zone) + " · " + clock(minutesOf(from, zone)) + "–" + clock(minutesOf(to, zone)) + " · " + duration(to.toEpochMilli() - from.toEpochMilli()))
        Fact(
            if (entry.tasks.size > 1) "Tasks" else "Task",
            entry.tasks.joinToString("\n") { it.name + if (it.goalName.isNotBlank()) " · ${it.goalName}" else "" }.ifEmpty { null },
        )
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
    var task by remember { mutableStateOf(choiceOf(entry)) }
    var categoryId by remember { mutableStateOf(entry?.ownCategory() ?: "") }
    var creatingCategory by remember { mutableStateOf(false) }
    var newCategoryName by remember { mutableStateOf("") }
    // The tasks to mark as done, by id.
    var complete by remember { mutableStateOf(emptySet<String>()) }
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

    /** The chosen tasks as an entry shows them. */
    fun chosen() = task.tasks.map { t ->
        entry?.tasks?.firstOrNull { it.id == t.id } ?: EntryTask(t.id, t.name, t.goalId, "", "started", t.categoryId)
    }

    /** What the server would refuse. Said here, since the form is gone by the time it does. */
    fun problem(): String? {
        val from = if (hasStart) startAt else initialStart
        val to = if (hasEnd) endAt else null
        val now = Instant.now().plusSeconds(60)
        return when {
            from != null && to != null && to <= from -> "The end has to be after the start"
            to != null && to > now -> "An entry can't end in the future"
            from != null && to != null && to.toEpochMilli() - from.toEpochMilli() > 24 * HOUR_MS -> "An entry can't be longer than 24 hours"
            running && mode is EntryMode.Edit && from != null && from > now -> "A timer can't start in the future"
            (mode is EntryMode.Create || mode is EntryMode.Stop || (mode is EntryMode.Edit && !running)) && title.isBlank() && task.isEmpty ->
                "Give the entry a title or link it to a task"
            else -> null
        }
    }

    fun save() {
        if ((hasStart && startAt == null) || (hasEnd && endAt == null)) {
            error = "Write times like 9:30 or 18:05"
            return
        }
        val (shares, problem) = task.shares()
        (problem ?: problem())?.let {
            error = it
            return
        }
        val body = buildJsonObject {
            put("title", JsonPrimitive(title.trim().ifEmpty { null }))
            put("description", JsonPrimitive(description.trim().ifEmpty { null }))
            put("focus", JsonPrimitive(focus.toIntOrNull()))
            putJsonArray("taskIds") { task.tasks.forEach { add(it.id) } }
            task.newTask?.let {
                putJsonObject("newTask") {
                    put("name", it.name.trim())
                    put("goalId", JsonPrimitive(it.goalId))
                }
            }
            if (task.takesCategory) put("categoryId", JsonPrimitive(categoryId.ifEmpty { null }))
            put("taskShares", shares?.let { list -> JsonArray(list.map(::JsonPrimitive)) } ?: JsonNull)
            put("personIds", JsonArray(people.personIds.map(::JsonPrimitive)))
            put("medium", JsonPrimitive(people.medium))
            put("initiatedBy", JsonArray(people.initiatedBy.filter { it == "me" || it in people.personIds }.map(::JsonPrimitive)))
            put("topic", JsonPrimitive(people.topic))
            put("reason", JsonPrimitive(people.reason))
            if (mode != EntryMode.Start) {
                val done = task.tasks.map { it.id }.filter { it in complete }
                if (done.isNotEmpty()) putJsonArray("completeTaskIds") { done.forEach { add(it) } }
                if (task.newTask != null && NEW in complete) put("completeNewTask", true)
            }
            if (hasStart) put("start", startAt.toString())
            when {
                mode is EntryMode.Stop -> if (endedEarlier) put("at", endAt.toString())
                hasEnd -> put("end", endAt.toString())
            }
        }
        // The server won't stop a timer that is over a day old by itself: that has to be sorted out here.
        val old = repo.timer.value
        if (mode == EntryMode.Start && old != null && old.isStale()) return run { repo.startTimer(body) }
        when (mode) {
            is EntryMode.Create -> repo.addEntrySoon(body, chosen(), zone)
            is EntryMode.Edit -> repo.editEntrySoon(mode.entry, body, chosen(), zone)
            EntryMode.Start -> repo.startSoon(body, chosen(), zone)
            is EntryMode.Stop -> repo.stopSoon(mode.entry, body, chosen())
        }
        onDismiss()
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
        LTextField(if (task.isEmpty) "What did you work on?" else "Title (optional)", title, { title = it })
        TaskPicker(repo, task) { task = it }
        if (task.takesCategory) {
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
        if (mode != EntryMode.Start && (mode is EntryMode.Stop || !running)) {
            val named = task.named
            named.forEach { (id, name) ->
                if (entry?.tasks.orEmpty().any { it.id == id && it.status == "completed" }) {
                    Text(if (named.size > 1) "“$name” is already completed." else "This task is already completed.", style = Type.bodySmall)
                } else {
                    fun tick(on: Boolean) {
                        complete = if (on) complete + id else complete - id
                    }
                    Row(Modifier.fillMaxWidth().clickable { tick(id !in complete) }, verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(id in complete, { tick(it) })
                        Text(if (named.size > 1) "Complete “$name”" else "Complete the task with this entry", style = Type.body)
                    }
                }
            }
        }
        if (creatingCategory) CategorySheet(repo, null, onSaved = { categoryId = it.id }, initialName = newCategoryName) { creatingCategory = false }
        ErrorNote(error)
        val valid = !busy && task.newTask?.name?.isBlank() != true
        SheetActions(
            when (mode) {
                EntryMode.Start -> "Start"
                is EntryMode.Stop -> "Stop and save"
                else -> "Save"
            },
            { save() }, onDismiss, enabled = valid,
        )
        if (mode is EntryMode.Stop) {
            LButton("Discard timer", { repo.discardSoon(mode.entry); onDismiss() }, Modifier.fillMaxWidth(), variant = Variant.Ghost, enabled = !busy)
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
                    else {
                        if (running) repo.discardSoon(mode.entry) else repo.deleteEntrySoon(mode.entry.id)
                        onDismiss()
                    }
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

/** Picks the tasks for a time entry. Only tasks that aren't completed are offered. */
@Composable
private fun TaskPicker(repo: ChronicleRepository, value: TaskChoice, onChange: (TaskChoice) -> Unit) {
    var open by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    val goals = load(repo, "goals") { repo.goals() }.data.orEmpty()
    fun close() {
        open = false
        query = ""
    }
    val chosen = value.tasks.map { it.id }.toSet()
    fun toggle(task: Picked) =
        onChange(value.with(tasks = if (task.id in chosen) value.tasks.filter { it.id != task.id } else value.tasks + task))
    val names = value.tasks.map { it.name } + listOfNotNull(value.newTask?.let { "New task" })
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Label(if (names.size > 1) "Tasks" else "Task")
        Row(
            Modifier.fillMaxWidth().heightIn(min = 48.dp).border(1.dp, Tokens.lineStrong, Shape)
                .clickable { open = !open }.semantics { contentDescription = "Choose task" }.padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                names.joinToString(", ").ifEmpty { "No task" },
                style = Type.body.copy(color = if (names.isEmpty()) Tokens.text3 else Tokens.text),
                modifier = Modifier.weight(1f),
            )
            Icon(Icons.Rounded.KeyboardArrowDown, null, tint = Tokens.text2)
        }
        if (open) {
            val tasks = load(repo, "open-tasks") { repo.openTasks() }
            val needle = query.trim()
            val all = tasks.data.orEmpty().filterNot { isNew(it.id) }.map { Picked(it.id, it.name, it.goalId, it.categoryId) to it.goalName }
            val goalOf = all.associate { it.first.id to it.second }
            // Ticked tasks stay on top, including ones that are no longer open.
            val shown = if (needle.isEmpty()) {
                value.tasks + all.map { it.first }.filter { it.id !in chosen }
            } else {
                all.filter { it.first.name.contains(needle, true) || it.second.contains(needle, true) }.map { it.first }
            }
            Column(
                Modifier.fillMaxWidth().background(Tokens.surface, Shape).border(1.dp, Tokens.line, Shape).padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                LTextField("Search open tasks", query, { query = it })
                Column(Modifier.heightIn(max = 240.dp).verticalScroll(rememberScrollState())) {
                    if (needle.isEmpty()) PickRow("No task", null) {
                        onChange(TaskChoice())
                        close()
                    }
                    shown.forEach { t ->
                        PickRow(t.name, goalOf[t.id]?.ifEmpty { "No goal" }, t.id in chosen) { toggle(t) }
                    }
                    if (tasks.data != null && shown.isEmpty() && needle.isNotEmpty()) {
                        Text("No open task matches.", style = Type.bodySmall, modifier = Modifier.padding(10.dp))
                    }
                }
                ErrorNote(tasks.error)
                LButton(
                    if (needle.isEmpty()) "+  Create a new task" else "+  Create “$needle” as a new task",
                    {
                        onChange(value.with(newTask = NewTask(needle, null)))
                        close()
                    },
                )
                LButton("Done", ::close, variant = Variant.Ghost)
            }
        }
    }
    value.newTask?.let { new ->
        LTextField("New task", new.name, { onChange(value.with(newTask = new.copy(name = it))) })
        val options = listOf("" to "No goal") + goals.filterNot { isNew(it.id) }.map { it.id to it.name }
        val scope = androidx.compose.runtime.rememberCoroutineScope()
        SearchChoice("In goal", options, new.goalId.orEmpty(), createLabel = "New goal", onCreate = { typed ->
            if (typed.isNotBlank()) scope.launch { runCatching { repo.createGoal(typed) }.onSuccess { onChange(value.with(newTask = new.copy(goalId = it.id))) } }
        }) { onChange(value.with(newTask = new.copy(goalId = it.ifEmpty { null }))) }
        LButton("Don’t create it", { onChange(value.with(newTask = null)) }, variant = Variant.Ghost)
    }
    val named = value.named
    if (named.size > 1) {
        Label("Multipliers, adding up to 1. Blank is an equal part.")
        val equal = tidy(1.0 / named.size)
        named.forEach { (id, name) ->
            LTextField(name, value.multipliers[id].orEmpty(), { typed ->
                val kept = typed.replace(',', '.').filter { it.isDigit() || it == '.' }.take(6)
                onChange(value.copy(multipliers = value.multipliers + (id to kept)))
            }, placeholder = equal)
        }
        value.shares().second?.let { Text(it, style = Type.bodySmall.copy(color = Tokens.warn)) }
    }
}

@Composable
private fun PickRow(name: String, detail: String?, ticked: Boolean = false, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable(onClick = onClick).padding(horizontal = 10.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.Center) {
            Text(name, style = Type.body)
            if (detail != null) Text(detail, style = Type.label)
        }
        if (ticked) Icon(Icons.Rounded.Check, "Chosen", tint = Tokens.text)
    }
}

/** The editor for one existing time entry, for features that only know its id and a day it covers. */
@Composable
fun EntryEditor(repo: ChronicleRepository, timezone: String, id: String, date: String, onDismiss: () -> Unit) {
    val loaded = load(repo, id) {
        // An old copy that doesn't have it says nothing about whether it exists.
        repo.entries(date, date).also { list -> if (Remembered.isOn) check(list.any { it.id == id }) }
    }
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
