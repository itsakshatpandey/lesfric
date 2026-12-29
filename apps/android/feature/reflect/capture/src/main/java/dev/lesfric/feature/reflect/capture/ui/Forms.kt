@file:OptIn(ExperimentalLayoutApi::class)

package dev.lesfric.feature.reflect.capture.ui

import dev.lesfric.core.network.Remembered
import dev.lesfric.core.network.isNew
import dev.lesfric.core.ui.LocalPhotoSlots
import dev.lesfric.core.ui.matches
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.CaptureRequest
import dev.lesfric.core.ui.CaptureSlots
import dev.lesfric.core.ui.DateField
import dev.lesfric.core.ui.Fact
import dev.lesfric.core.ui.Prose
import dev.lesfric.core.ui.ViewSheet
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.LocalPeopleSlots
import dev.lesfric.core.ui.Markdown
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.feature.reflect.capture.data.CaptureRepository
import dev.lesfric.feature.reflect.capture.data.Event
import dev.lesfric.feature.reflect.capture.data.Feeling
import dev.lesfric.feature.reflect.capture.data.ProgressNote
import dev.lesfric.feature.reflect.capture.data.Thought
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private fun ids(values: List<String>) = JsonArray(values.map(::JsonPrimitive))
private val clockFormat = DateTimeFormatter.ofPattern("HH:mm")
private val moments = listOf("start" to "Start of day", "day" to "During the day", "end" to "End of day")
private val usualTime = mapOf("start" to "08:00", "day" to "13:00", "end" to "23:59")

/** The date and time of a record, as two editable fields. */
private class When(private val zone: ZoneId, private val original: String?, date: String?, moment: String) {
    private val today = LocalDate.now(zone).toString()
    private val start = original?.let { Instant.parse(it).atZone(zone) }
    private val firstDate = start?.toLocalDate()?.toString() ?: date ?: today
    private val firstTime = start?.format(clockFormat)
        ?: if (firstDate == today) LocalTime.now(zone).format(clockFormat) else usualTime.getValue(moment)
    var day by mutableStateOf(firstDate)
    var time by mutableStateOf(firstTime)

    /** Adds `at` when it needs sending, or returns what is wrong with it. */
    fun put(into: JsonObjectBuilder): String? {
        if (original != null && day == firstDate && time == firstTime) return null
        if (original == null && day == today && time == firstTime) return null
        val clock = runCatching { LocalTime.parse(time.trim().padStart(5, '0')) }.getOrNull()
            ?: return "Write the time like 18:30"
        val at = LocalDate.parse(day).atTime(clock).atZone(zone).toInstant()
        if (at.isAfter(Instant.now().plusSeconds(60))) return "That hasn’t happened yet"
        into.put("at", at.toString())
        return null
    }
}

@Composable
private fun WhenFields(value: When) {
    DateField("On", value.day) { if (it != null) value.day = it }
    LTextField("At", value.time, { value.time = it }, placeholder = "18:30")
}

@Composable
private fun MomentChips(selected: String, onSelect: (String) -> Unit) {
    Label("Part of the day")
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        moments.forEach { (key, label) -> Chip(label, key == selected, { onSelect(key) }) }
    }
}

@Composable
private fun DeleteButton(what: String, action: Action, onDismiss: () -> Unit, delete: suspend () -> Unit) {
    var confirm by remember { mutableStateOf(false) }
    LButton(
        if (confirm) "Tap again to delete for good" else "Delete $what",
        { if (!confirm) confirm = true else action.run(then = onDismiss) { delete() } },
        variant = if (confirm) Variant.Danger else Variant.Ghost,
        enabled = !action.busy,
    )
}

/** For what goes at once: the form closes, and the rest happens behind it. */
@Composable
private fun DeleteButton(what: String, onDismiss: () -> Unit, delete: () -> Unit) {
    var confirm by remember { mutableStateOf(false) }
    LButton(
        if (confirm) "Tap again to delete for good" else "Delete $what",
        {
            if (!confirm) confirm = true
            else {
                delete()
                onDismiss()
            }
        },
        variant = if (confirm) Variant.Danger else Variant.Ghost,
    )
}

/** How many of the latest events are offered, besides those already chosen. */
private const val OFFERED_EVENTS = 12

/** Which events a thought or feeling is about. Hidden until there is one to pick. */
@Composable
private fun EventChips(repo: CaptureRepository, zone: ZoneId, value: List<String>, onChange: (List<String>) -> Unit) {
    val today = remember { LocalDate.now(zone).toString() }
    val events = load(repo, "events-recent") { repo.events(Dates.addDays(today, -365), today).sortedByDescending { Instant.parse(it.at) } }
    val shown = events.data.orEmpty().filterNot { isNew(it.id) }.filterIndexed { i, e -> i < OFFERED_EVENTS || e.id in value }
    if (shown.isEmpty()) return
    Label("About an event (optional)")
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        shown.forEach { e ->
            val on = e.id in value
            Chip(e.description.take(40), on, { onChange(if (on) value - e.id else value + e.id) })
        }
    }
}

@Composable
private fun FeelingForm(
    repo: CaptureRepository,
    zone: ZoneId,
    feeling: Feeling?,
    initialPeople: List<String>,
    date: String? = null,
    initialMoment: String = "day",
    onDismiss: () -> Unit,
    initialEvents: List<String> = emptyList(),
    initialInteractions: List<String> = emptyList(),
) {
    val types = load(repo, "types") { repo.feelingTypes() }
    var typeId by remember { mutableStateOf(feeling?.feelingTypeId) }
    var note by remember { mutableStateOf(feeling?.note ?: "") }
    var outcome by remember { mutableStateOf(feeling?.outcome ?: "") }
    var moment by remember { mutableStateOf(feeling?.moment ?: initialMoment) }
    var personIds by remember { mutableStateOf(feeling?.personIds ?: initialPeople) }
    var eventIds by remember { mutableStateOf(feeling?.eventIds ?: initialEvents) }
    var interactionIds by remember { mutableStateOf(feeling?.interactionIds ?: initialInteractions) }
    val time = remember { When(zone, feeling?.at, date, initialMoment) }
    var creating by remember { mutableStateOf(false) }
    var logged by remember { mutableStateOf<Feeling?>(null) }
    val action = rememberAction()

    fun save() {
        val id = typeId
        if (id == null) {
            action.error = "Choose what you’re feeling"
            return
        }
        var problem: String? = null
        val body = buildJsonObject {
            put("feelingTypeId", id)
            put("note", JsonPrimitive(note.trim().ifEmpty { null }))
            if (feeling != null) put("outcome", JsonPrimitive(outcome.trim().ifEmpty { null }))
            put("moment", moment)
            put("personIds", ids(personIds))
            put("eventIds", ids(eventIds))
            put("interactionIds", ids(interactionIds))
            problem = time.put(this)
        }
        if (problem != null) {
            action.error = problem
            return
        }
        // After a difficult one there is more to show, once it is saved.
        val bad = (types.data?.firstOrNull { it.id == id }?.tone ?: 0) < 0
        if (feeling == null && bad) {
            var saved: Feeling? = null
            action.run(then = { logged = saved }) { saved = repo.saveFeeling(null, body) }
        } else {
            repo.saveFeelingSoon(feeling, body, zone)
            onDismiss()
        }
    }

    logged?.let {
        Nudge(repo, zone, it, onDismiss)
        return
    }
    Sheet(if (feeling == null) "How do you feel?" else "Edit feeling", onDismiss) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            types.data.orEmpty().forEach { type ->
                Chip("${type.name} ${toneNumber(type.tone)}", type.id == typeId, {
                    typeId = type.id
                    action.error = null
                }, type.color)
            }
            Chip("+  New category", false, { creating = true })
        }
        if (types.data?.isEmpty() == true) {
            Text("You have no feeling categories yet. Tap any of these to add it, or make your own.", style = Type.bodySmall)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                starterFeelings.forEach { starter ->
                    Chip("${starter.name} ${toneNumber(starter.tone)}", false, { action.run { repo.saveFeelingType(null, starter.body()) } }, starter.color)
                }
            }
        }
        LTextField("Description (optional)", note, { note = it }, singleLine = false, minLines = 2)
        if (feeling != null) LTextField("How did it turn out? (optional)", outcome, { outcome = it }, singleLine = false, minLines = 2)
        MomentChips(moment) { moment = it }
        WhenFields(time)
        LocalPeopleSlots.current?.Picker("About", personIds) { personIds = it }
        EventChips(repo, zone, eventIds) { eventIds = it }
        LocalPeopleSlots.current?.InteractionPicker(personIds, interactionIds) { ids, people ->
            interactionIds = ids
            // Everyone in it is who this is about; any of them can be taken off again.
            personIds = (personIds + people).distinct()
        }
        ErrorNote(action.error ?: types.error)
        SheetActions("Save", { save() }, onDismiss, enabled = !action.busy)
        if (feeling != null) DeleteButton("feeling", onDismiss) { repo.deleteFeelingSoon(feeling.id) }
    }
    if (creating) FeelingTypeSheet(repo, null, { creating = false }, onSaved = { typeId = it.id })
}

/** After a difficult feeling: the last few times it came up. Closes itself if there are none. */
@Composable
private fun Nudge(repo: CaptureRepository, zone: ZoneId, feeling: Feeling, onDismiss: () -> Unit) {
    val today = remember { LocalDate.now(zone).toString() }
    val past = load(repo, "nudge-${feeling.id}", fresh = true) {
        repo.feelingsIn(Dates.addDays(today, -364), today)
            .filter { it.feelingTypeId == feeling.feelingTypeId && it.id != feeling.id }
            .sortedByDescending { Instant.parse(it.at) }.take(3)
    }
    val types = load(repo, "types") { repo.feelingTypes() }
    val list = past.data
    if (past.error != null || list?.isEmpty() == true) {
        androidx.compose.runtime.LaunchedEffect(Unit) { onDismiss() }
        return
    }
    if (list == null) return
    val name = types.data?.firstOrNull { it.id == feeling.feelingTypeId }?.name ?: "this"
    Sheet("You’ve felt ${name.lowercase()} before", onDismiss) {
        list.forEach { old ->
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(Dates.short(Instant.parse(old.at).atZone(zone).toLocalDate().toString(), today), style = Type.label)
                old.note?.let { Text(it, style = Type.body) }
                old.outcome?.let { Text("How it turned out: $it", style = Type.bodySmall) }
            }
        }
        LButton("Close", onDismiss, variant = Variant.Primary)
    }
}

@Composable
private fun ThoughtForm(
    repo: CaptureRepository,
    zone: ZoneId,
    thought: Thought?,
    initialPeople: List<String>,
    date: String? = null,
    initialMoment: String = "day",
    onDismiss: () -> Unit,
    initialEvents: List<String> = emptyList(),
    initialInteractions: List<String> = emptyList(),
    initialActionable: Boolean = false,
) {
    var actionable by remember { mutableStateOf(thought?.actionable ?: initialActionable) }
    var text by remember { mutableStateOf(thought?.text ?: "") }
    var moment by remember { mutableStateOf(thought?.moment ?: initialMoment) }
    var personIds by remember { mutableStateOf(thought?.personIds ?: initialPeople) }
    var eventIds by remember { mutableStateOf(thought?.eventIds ?: initialEvents) }
    var interactionIds by remember { mutableStateOf(thought?.interactionIds ?: initialInteractions) }
    val time = remember { When(zone, thought?.at, date, initialMoment) }
    val action = rememberAction()
    Sheet(if (thought == null) "New thought" else "Edit thought", onDismiss) {
        LTextField("What’s on your mind?", text, { text = it }, singleLine = false, minLines = 4)
        Chip(if (actionable) "✓ Something to act on" else "Something to act on", actionable, { actionable = !actionable })
        MomentChips(moment) { moment = it }
        WhenFields(time)
        LocalPeopleSlots.current?.Picker("About", personIds) { personIds = it }
        EventChips(repo, zone, eventIds) { eventIds = it }
        LocalPeopleSlots.current?.InteractionPicker(personIds, interactionIds) { ids, people ->
            interactionIds = ids
            // Everyone in it is who this is about; any of them can be taken off again.
            personIds = (personIds + people).distinct()
        }
        ErrorNote(action.error)
        SheetActions("Save", {
            var problem: String? = null
            val body = buildJsonObject {
                put("text", text.trim())
                put("actionable", actionable)
                put("moment", moment)
                put("personIds", ids(personIds))
                put("eventIds", ids(eventIds))
                put("interactionIds", ids(interactionIds))
                problem = time.put(this)
            }
            if (problem != null) action.error = problem
            else {
                repo.saveThoughtSoon(thought, body, zone)
                onDismiss()
            }
        }, onDismiss, enabled = text.isNotBlank())
        if (thought != null) DeleteButton("thought", onDismiss) { repo.deleteThoughtSoon(thought.id) }
    }
}

@Composable
private fun EventForm(repo: CaptureRepository, zone: ZoneId, event: Event?, date: String? = null, onDismiss: () -> Unit) {
    var text by remember { mutableStateOf(event?.description ?: "") }
    val today = remember { LocalDate.now(zone).toString() }
    val firstDay = remember { event?.let { Instant.parse(it.at).atZone(zone).toLocalDate().toString() } ?: date ?: today }
    var day by remember { mutableStateOf(firstDay) }
    val action = rememberAction()
    val draft = LocalPhotoSlots.current?.rememberDraft()
    // Set once a new event is saved, so that trying a failed picture again doesn't make a second one.
    var createdId by remember { mutableStateOf<String?>(null) }
    Sheet(if (event == null) "New event" else "Edit event", onDismiss) {
        LTextField("What happened?", text, { text = it }, singleLine = false, minLines = 3)
        DateField("On", day) { if (it != null) day = it }
        if (event == null) draft?.Card()
        else LocalPhotoSlots.current?.Photos("event", event.id)
        ErrorNote(action.error)
        SheetActions("Save", {
            val body = buildJsonObject {
                put("description", text.trim())
                // An event belongs to a day. Noon keeps it on that day; today's is stamped by the server.
                val untouched = if (event == null) day == today else day == firstDay
                if (!untouched) {
                    val noon = LocalDate.parse(day).atTime(12, 0).atZone(zone).toInstant()
                    put("at", minOf(noon, Instant.now()).toString())
                }
            }
            if (day > today) action.error = "That hasn’t happened yet"
            else if (event != null || (createdId == null && draft?.isEmpty != false)) {
                repo.saveEventSoon(event, body, zone)
                onDismiss()
            } else action.run(then = onDismiss) {
                // The pictures need an event to go to.
                val saved = repo.saveEvent(createdId, body)
                createdId = saved.id
                draft?.upload("event", saved.id)
            }
        }, onDismiss, enabled = !action.busy && text.isNotBlank())
        if (event != null) DeleteButton("event", onDismiss) { repo.deleteEventSoon(event.id) }
    }
}

@Composable
internal fun PlanSheet(repo: CaptureRepository, zone: ZoneId, date: String?, onDismiss: () -> Unit) {
    var day by remember { mutableStateOf(date ?: LocalDate.now(zone).toString()) }
    val existing = load(repo, "plan-$day", fresh = true) { repo.plans(day, day) }
    var text by remember(day, existing.data) { mutableStateOf(existing.data?.firstOrNull()?.text ?: "") }
    val action = rememberAction()
    Sheet("Plan for the day", onDismiss) {
        DateField("On", day) { if (it != null) day = it }
        LTextField("How do you want the day to go?", text, { text = it }, singleLine = false, minLines = 5)
        ErrorNote(action.error ?: existing.error)
        SheetActions("Save", {
            action.run(then = onDismiss) { repo.savePlan(day, text.trim()) }
        }, onDismiss, enabled = !action.busy && text.isNotBlank() && existing.data != null)
        if (existing.data?.isNotEmpty() == true) DeleteButton("plan", action, onDismiss) { repo.deletePlan(day) }
    }
}

/** One page of a category's journal. [categoryId] is null when the category is still to be chosen. */
@Composable
internal fun JournalSheet(repo: CaptureRepository, zone: ZoneId, categoryId: String?, date: String?, onDismiss: () -> Unit) {
    var day by remember { mutableStateOf(date ?: LocalDate.now(zone).toString()) }
    var category by remember { mutableStateOf(categoryId) }
    val categories = load(repo, "categories") { repo.categories() }
    val pages = load(repo, "journals-$day", fresh = true) { repo.journals(day, day) }
    val existing = pages.data?.firstOrNull { it.categoryId == category }
    var text by remember(day, category, pages.data) { mutableStateOf(existing?.text ?: "") }
    val action = rememberAction()
    Sheet("Journal", onDismiss) {
        Label("Category")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            categories.data.orEmpty().filter { !it.archived || it.id == category }.forEach {
                Chip(it.name, it.id == category, { category = it.id })
            }
        }
        if (categories.data?.isEmpty() == true) Text("Journals are kept per category. Add a category in Chronicle first.", style = Type.bodySmall)
        DateField("On", day) { if (it != null) day = it }
        LTextField("Write", text, { text = it }, singleLine = false, minLines = 6)
        if (text.contains("{{entry:")) {
            Text("Lines like {{entry:…}} are time entries. They fill in with the entry’s details when the page is read, so keep each one where you want it to appear.", style = Type.bodySmall)
            if (existing != null) {
                Label("As it reads")
                Markdown(existing.body)
            }
        }
        ErrorNote(action.error ?: categories.error ?: pages.error)
        SheetActions("Save", {
            val id = category
            if (id == null) action.error = "Choose a category"
            else action.run(then = onDismiss) { repo.saveJournal(id, day, text.trim()) }
        }, onDismiss, enabled = !action.busy && text.isNotBlank() && pages.data != null)
        if (existing != null) DeleteButton("page", action, onDismiss) { repo.deleteJournal(existing.categoryId, day) }
    }
}

@Composable
private fun ProgressForm(repo: CaptureRepository, zone: ZoneId, note: ProgressNote?, date: String?, onDismiss: () -> Unit) {
    var day by remember { mutableStateOf(note?.date ?: date ?: LocalDate.now(zone).toString()) }
    var text by remember { mutableStateOf(note?.text ?: "") }
    var goalIds by remember { mutableStateOf(note?.goalIds ?: emptyList()) }
    val goals = load(repo, "goals") { repo.goals() }
    var query by remember { mutableStateOf("") }
    Sheet(if (note == null) "What moved forward?" else "Edit progress", onDismiss) {
        LTextField("Progress", text, { text = it }, singleLine = false, minLines = 3)
        DateField("On", day) { if (it != null) day = it }
        if (goals.data.orEmpty().isNotEmpty()) {
            Label("Goals (optional)")
            LTextField("Search goals", query, { query = it })
            // Picked goals stay in view whatever is typed, so it's clear what will be saved.
            val shownGoals = goals.data.orEmpty().filter { it.id in goalIds || matches(query.trim(), it.name) }
            if (shownGoals.isEmpty()) Text("No goal matches.", style = Type.bodySmall)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                shownGoals.forEach {
                    Chip(it.name, it.id in goalIds, { goalIds = if (it.id in goalIds) goalIds - it.id else goalIds + it.id })
                }
            }
        }
        ErrorNote(goals.error)
        SheetActions("Save", {
            val body = buildJsonObject {
                put("date", day)
                put("text", text.trim())
                put("goalIds", ids(goalIds))
            }
            repo.saveProgressSoon(note, body)
            onDismiss()
        }, onDismiss, enabled = text.isNotBlank())
        if (note != null) DeleteButton("entry", onDismiss) { repo.deleteProgressSoon(note.id) }
    }
}

private fun whenLabel(at: String, zone: ZoneId): String {
    val time = Instant.parse(at).atZone(zone)
    return time.toLocalDate().toString() + " · " + time.format(clockFormat)
}

private fun momentLabel(moment: String) = moments.firstOrNull { it.first == moment }?.second

/** Feelings, thoughts, events and progress notes open to be read; Edit opens the form. */
@Composable
internal fun FeelingSheet(
    repo: CaptureRepository, zone: ZoneId, feeling: Feeling?, initialPeople: List<String>, date: String? = null,
    initialMoment: String = "day", onDismiss: () -> Unit, initialEvents: List<String> = emptyList(),
    initialInteractions: List<String> = emptyList(),
) {
    var editing by remember { mutableStateOf(feeling == null) }
    if (editing || feeling == null) {
        FeelingForm(repo, zone, feeling, initialPeople, date, initialMoment, onDismiss, initialEvents, initialInteractions)
        return
    }
    val types = load(repo, "types") { repo.feelingTypes() }
    ViewSheet(types.data?.firstOrNull { it.id == feeling.feelingTypeId }?.name ?: "Feeling", { editing = true }, onDismiss) {
        Fact("When", whenLabel(feeling.at, zone) + (momentLabel(feeling.moment)?.let { " · $it" } ?: ""))
        Prose("Description", feeling.note)
        Prose("How it turned out", feeling.outcome)
        LocalPeopleSlots.current?.Names("About", feeling.personIds)
    }
}

@Composable
internal fun ThoughtSheet(
    repo: CaptureRepository, zone: ZoneId, thought: Thought?, initialPeople: List<String>, date: String? = null,
    initialMoment: String = "day", onDismiss: () -> Unit, initialEvents: List<String> = emptyList(),
    initialInteractions: List<String> = emptyList(), initialActionable: Boolean = false,
) {
    var editing by remember { mutableStateOf(thought == null) }
    if (editing || thought == null) {
        ThoughtForm(repo, zone, thought, initialPeople, date, initialMoment, onDismiss, initialEvents, initialInteractions, initialActionable)
        return
    }
    ViewSheet("Thought", { editing = true }, onDismiss) {
        Fact("When", whenLabel(thought.at, zone) + (momentLabel(thought.moment)?.let { " · $it" } ?: ""))
        Prose("Thought", thought.text)
        LocalPeopleSlots.current?.Names("About", thought.personIds)
        if (thought.actionable) Fact("To act on", if (thought.doneAt != null) "Done" else "Open")
        // Closed after either, since what is shown here is from before the change.
        if (!thought.actionable) LButton("Mark to act on", {
            repo.markActionableSoon(thought)
            onDismiss()
        })
        else if (thought.taskId != null) Text("Made into a task", style = Type.bodySmall)
        else LButton("Make it a task", {
            repo.makeTaskSoon(thought)
            onDismiss()
        })
    }
}

@Composable
internal fun EventSheet(repo: CaptureRepository, zone: ZoneId, event: Event?, date: String? = null, onDismiss: () -> Unit) {
    var editing by remember { mutableStateOf(event == null) }
    if (editing || event == null) {
        EventForm(repo, zone, event, date, onDismiss)
        return
    }
    ViewSheet("Event", { editing = true }, onDismiss) {
        Fact("On", Instant.parse(event.at).atZone(zone).toLocalDate().toString())
        Prose("What happened", event.description)
        LocalPhotoSlots.current?.Photos("event", event.id)
    }
}

@Composable
internal fun ProgressSheet(repo: CaptureRepository, zone: ZoneId, note: ProgressNote?, date: String?, onDismiss: () -> Unit) {
    var editing by remember { mutableStateOf(note == null) }
    if (editing || note == null) {
        ProgressForm(repo, zone, note, date, onDismiss)
        return
    }
    val goals = load(repo, "goals") { repo.goals() }
    ViewSheet("Progress", { editing = true }, onDismiss) {
        Fact("On", note.date)
        Prose("Progress", note.text)
        Fact("Goals", note.goalIds.mapNotNull { id -> goals.data?.firstOrNull { it.id == id }?.name }.joinToString(", "))
    }
}

/** Capture's forms, for the other screens that open them. */
fun captureSlots(repo: CaptureRepository, timezone: String): CaptureSlots = object : CaptureSlots {
    private val zone = ZoneId.of(timezone)

    @Composable
    override fun revision(): Int {
        val value by repo.revision.collectAsStateValue()
        return value
    }

    @Composable
    override fun Linked(eventId: String?, interactionId: String?, personIds: List<String>) =
        LinkedRecords(repo, zone, eventId, interactionId, personIds)

    @Composable
    override fun Form(request: CaptureRequest, onDismiss: () -> Unit) {
        val id = request.id
        val day = request.date ?: Dates.today(timezone)
        when (request.kind) {
            "plan" -> PlanSheet(repo, zone, request.date, onDismiss)
            "journal" -> JournalSheet(repo, zone, id, request.date, onDismiss)
            "feeling" -> if (id == null) FeelingSheet(repo, zone, null, emptyList(), request.date, request.moment, onDismiss)
            else Existing(id, { repo.feelingsIn(day, day).firstOrNull { it.id == id } }) { FeelingSheet(repo, zone, it, emptyList(), onDismiss = onDismiss) }
            "thought" -> if (id == null) ThoughtSheet(repo, zone, null, emptyList(), request.date, request.moment, onDismiss)
            else Existing(id, { repo.thoughtsIn(day, day).firstOrNull { it.id == id } }) { ThoughtSheet(repo, zone, it, emptyList(), onDismiss = onDismiss) }
            "event" -> if (id == null) EventSheet(repo, zone, null, request.date, onDismiss)
            else Existing(id, { repo.events(day, day).firstOrNull { it.id == id } }) { EventSheet(repo, zone, it, onDismiss = onDismiss) }
            "progress" -> if (id == null) ProgressSheet(repo, zone, null, request.date, onDismiss)
            else Existing(id, { repo.progress(day, day).firstOrNull { it.id == id } }) { ProgressSheet(repo, zone, it, null, onDismiss) }
        }
    }

    /** Fetches the record to edit, and keeps it while the form is open. */
    @Composable
    private fun <T : Any> Existing(id: String, fetch: suspend () -> T?, form: @Composable (T) -> Unit) {
        var found by remember(id) { mutableStateOf<T?>(null) }
        androidx.compose.runtime.LaunchedEffect(id) { found = Remembered.recall(fetch) ?: runCatching { fetch() }.getOrNull() }
        found?.let { form(it) }
    }
}

@Composable
private fun <T> kotlinx.coroutines.flow.StateFlow<T>.collectAsStateValue() =
    this.collectAsState()
