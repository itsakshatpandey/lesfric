package dev.lesfric.feature.reflect.connect.ui

import java.time.Duration
import dev.lesfric.feature.reflect.connect.data.LinkedEntry
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.LocalPhotoSlots
import dev.lesfric.core.ui.DateField
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.PeopleLink
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.feature.reflect.connect.data.ConnectRepository
import dev.lesfric.feature.reflect.connect.data.Interaction
import dev.lesfric.feature.reflect.connect.domain.clock
import dev.lesfric.feature.reflect.connect.domain.dateOf
import dev.lesfric.feature.reflect.connect.domain.initiatedLabel
import dev.lesfric.feature.reflect.connect.domain.instantAt
import dev.lesfric.feature.reflect.connect.domain.mediumLabel
import dev.lesfric.feature.reflect.connect.domain.minutesOf
import dev.lesfric.feature.reflect.connect.domain.nameList
import dev.lesfric.feature.reflect.connect.domain.parseClock
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

internal sealed interface Opened {
    data class Create(
        val date: String,
        val start: Instant? = null,
        val allDay: Boolean = false,
        val personIds: List<String> = emptyList(),
    ) : Opened

    data class Edit(val interaction: Interaction) : Opened
}

/** Allows for times typed to the minute against entries that start and end on a second. */
private const val SLACK_MS = 60_000L
private const val HALF_HOUR_MS = 30 * 60_000L

@Composable
private fun Check(title: String, checked: Boolean, onChange: (Boolean) -> Unit, detail: String? = null) {
    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable { onChange(!checked) }, verticalAlignment = Alignment.CenterVertically) {
        Checkbox(checked, onChange)
        Column {
            Text(title, style = Type.body)
            if (detail != null) Text(detail, style = Type.bodySmall)
        }
    }
}

/** An existing interaction opens to be read; a new one opens straight to the form. */
@Composable
internal fun InteractionSheet(repo: ConnectRepository, zone: ZoneId, opened: Opened, onDismiss: () -> Unit) {
    var editing by remember { mutableStateOf(opened !is Opened.Edit) }
    if (editing) InteractionForm(repo, zone, opened, onDismiss)
    else InteractionView(repo, zone, (opened as Opened.Edit).interaction, { editing = true }, onDismiss)
}

@Composable
private fun InteractionView(repo: ConnectRepository, zone: ZoneId, item: Interaction, onEdit: () -> Unit, onDismiss: () -> Unit) {
    val people = load(repo, "people") { repo.people() }
    val names = item.personIds.mapNotNull { id -> people.data?.firstOrNull { it.id == id }?.name }
    val mediums = mediumOptions(repo)
    val whenText = if (item.start == null) {
        item.date.orEmpty() + " · here and there"
    } else {
        val from = Instant.parse(item.start)
        val to = item.end?.let { Instant.parse(it) } ?: from
        dateOf(from, zone) + " · " + clock(minutesOf(from, zone)) + "–" + clock(minutesOf(to, zone))
    }
    dev.lesfric.core.ui.ViewSheet("Interaction with ${nameList(names)}", onEdit, onDismiss) {
        dev.lesfric.core.ui.Fact("When", whenText)
        dev.lesfric.core.ui.Fact("With", names.joinToString(", "))
        dev.lesfric.core.ui.Fact("How", mediumLabel(item.medium, mediums))
        dev.lesfric.core.ui.Fact("Who reached out", initiatedLabel(item.initiatedBy) { ids -> ids.mapNotNull { id -> people.data?.firstOrNull { it.id == id }?.name } })
        dev.lesfric.core.ui.Fact("Topic", item.topic)
        dev.lesfric.core.ui.Fact("Why", item.reason)
        dev.lesfric.core.ui.Prose("Summary", item.summary)
        LocalPhotoSlots.current?.Photos("interaction", item.id)
    }
}

/** Records or edits a standalone interaction, and links it to the time tracker if wanted. */
@Composable
private fun InteractionForm(repo: ConnectRepository, zone: ZoneId, opened: Opened, onDismiss: () -> Unit) {
    val current = (opened as? Opened.Edit)?.interaction
    val openedAt = remember { Instant.now().toEpochMilli() / 60_000 * 60_000 }
    val today = remember { LocalDate.now(zone).toString() }
    val (initialFrom, initialTo) = remember {
        val create = opened as? Opened.Create
        when {
            current?.start != null -> Instant.parse(current.start) to Instant.parse(current.end ?: current.start)
            current != null -> current.date.orEmpty().ifEmpty { today }.let { instantAt(it, 540, zone) to instantAt(it, 570, zone) }
            create?.start != null -> create.start to create.start.plusMillis(HALF_HOUR_MS)
            // The last half hour today; 9:00–9:30 on any other day.
            create!!.date == today && !create.allDay -> Instant.ofEpochMilli(openedAt - HALF_HOUR_MS) to Instant.ofEpochMilli(openedAt)
            else -> instantAt(create.date, 540, zone) to instantAt(create.date, 570, zone)
        }
    }

    var personIds by remember { mutableStateOf(current?.personIds ?: (opened as Opened.Create).personIds) }
    var allDay by remember { mutableStateOf(current?.allDay ?: (opened as Opened.Create).allDay) }
    var startDate by remember { mutableStateOf(dateOf(initialFrom, zone)) }
    var startTime by remember { mutableStateOf(clock(minutesOf(initialFrom, zone))) }
    var endDate by remember { mutableStateOf(dateOf(initialTo, zone)) }
    var endTime by remember { mutableStateOf(clock(minutesOf(initialTo, zone))) }
    var summary by remember { mutableStateOf(current?.summary ?: "") }
    var details by remember { mutableStateOf(PeopleLink(medium = current?.medium, topic = current?.topic, reason = current?.reason, initiatedBy = current?.initiatedBy.orEmpty())) }
    var keepLink by remember { mutableStateOf(true) }
    var linkTo by remember { mutableStateOf<String?>(null) }
    var alsoTrack by remember { mutableStateOf(false) }
    var entryTitle by remember { mutableStateOf("") }
    var confirmDelete by remember { mutableStateOf(false) }
    val action = rememberAction()
    val draft = LocalPhotoSlots.current?.rememberDraft()
    // Set once a new interaction is saved, so that trying a failed picture again doesn't make a second one.
    var createdId by remember { mutableStateOf<String?>(null) }

    val startAt = parseClock(startTime)?.let { instantAt(startDate, it, zone) }
    val endAt = parseClock(endTime)?.let { instantAt(endDate, it, zone) }
    val valid = !allDay && startAt != null && endAt != null && endAt > startAt
    val linked = current?.timeEntry
    val offering = valid && linked == null

    val lastDate = if (offering) endDate else startDate
    val tracked = load(repo, Triple("tracked", startDate, lastDate)) { repo.trackedEntries(startDate, lastDate) }
    val overlapping = if (offering) {
        tracked.data?.filter { e ->
            Instant.parse(e.start) < endAt && (e.end?.let { Instant.parse(it).toEpochMilli() } ?: (openedAt + SLACK_MS)) > startAt!!.toEpochMilli()
        }
    } else null
    // Linking is offered when one entry holds the whole interaction, not a row of them.
    val container = overlapping?.singleOrNull()?.takeIf { only ->
        Instant.parse(only.start).toEpochMilli() <= startAt!!.toEpochMilli() + SLACK_MS &&
            (only.end?.let { Instant.parse(it).toEpochMilli() } ?: openedAt) >= endAt!!.toEpochMilli() - SLACK_MS
    }
    val free = overlapping?.isEmpty() == true

    val people = load(repo, "people") { repo.people() }
    val names = personIds.mapNotNull { id -> people.data?.firstOrNull { it.id == id }?.name }
    val suggestedTitle = "${mediumLabel(details.medium, mediumOptions(repo)) ?: "Time"} with ${nameList(names)}"

    fun save() {
        when {
            personIds.isEmpty() -> {
                action.error = "Choose who this was with"
                return
            }
            !allDay && (startAt == null || endAt == null) -> {
                action.error = "Write times like 9:30 or 18:05"
                return
            }
            !allDay && !valid -> {
                action.error = "The end has to be after the start"
                return
            }
            if (allDay) startDate > today else endAt!!.isAfter(Instant.now().plusSeconds(60)) -> {
                action.error = "That hasn’t happened yet"
                return
            }
            !allDay && Duration.between(startAt, endAt) > Duration.ofHours(24) -> {
                action.error = "An interaction can’t be longer than 24 hours"
                return
            }
        }
        val body = buildJsonObject {
            put("personIds", JsonArray(personIds.map(::JsonPrimitive)))
            put("date", if (allDay) JsonPrimitive(startDate) else JsonNull)
            put("start", if (allDay) JsonNull else JsonPrimitive(startAt.toString()))
            put("end", if (allDay) JsonNull else JsonPrimitive(endAt.toString()))
            put("summary", JsonPrimitive(summary.trim().ifEmpty { null }))
            put("medium", JsonPrimitive(details.medium))
            // Someone taken off the interaction can't be left as having started it.
            put("initiatedBy", JsonArray(details.initiatedBy.filter { it == "me" || it in personIds }.map(::JsonPrimitive)))
            put("topic", JsonPrimitive(details.topic))
            put("reason", JsonPrimitive(details.reason))
            // The time entry was dealt with when it was first saved.
            if (createdId == null) when {
                container != null && linkTo == container.id -> put("timeEntryId", container.id)
                free && alsoTrack -> putJsonObject("newTimeEntry") { put("title", entryTitle.trim().ifEmpty { suggestedTitle }) }
                linked != null && !keepLink -> put("timeEntryId", JsonNull)
            }
        }
        if (current != null || (createdId == null && draft?.isEmpty != false)) {
            val entry = when {
                container != null && linkTo == container.id -> LinkedEntry(container.id, container.title ?: container.task?.name.orEmpty())
                else -> linked?.takeIf { keepLink }
            }
            repo.saveInteractionSoon(current, body, entry, "Interaction with ${nameList(names)}", zone)
            onDismiss()
        } else action.run(then = onDismiss) {
            // The pictures need an interaction to go to.
            val saved = repo.saveInteraction(createdId, body)
            createdId = saved.id
            draft?.upload("interaction", saved.id)
        }
    }

    Sheet(if (current == null) "New interaction" else "Edit interaction", onDismiss) {
        PeoplePicker(repo, "With", personIds) { personIds = it }
        Check("Here and there", allDay, { allDay = it }, "Small things with no time of their own, like sharing reels")
        if (allDay) {
            DateField("On", startDate) { if (it != null) startDate = it }
        } else {
            DateField("From", startDate) {
                if (it != null) {
                    if (endDate == startDate) endDate = it
                    startDate = it
                }
            }
            LTextField("Start time", startTime, { startTime = it }, placeholder = "09:00")
            DateField("Till", endDate) { if (it != null) endDate = it }
            LTextField("End time", endTime, { endTime = it }, placeholder = "09:30")
        }
        LTextField("Summary (optional)", summary, { summary = it }, singleLine = false, minLines = 2)
        DetailFields(repo, personIds, details) { details = it }
        when {
            linked != null -> Check("During “${linked.label}”", keepLink, { keepLink = it }, "Connected to this time entry")
            container != null -> Check(
                "Connect to “${container.title ?: container.task?.name ?: "No description"}”",
                linkTo == container.id,
                { linkTo = if (it) container.id else null },
                "You were tracking this at the time",
            )
            free -> {
                Check("Also create a time entry", alsoTrack, { alsoTrack = it }, "Nothing is tracked for these times")
                if (alsoTrack) LTextField("Time entry title", entryTitle, { entryTitle = it }, placeholder = suggestedTitle)
            }
        }
        if (current == null) draft?.Card()
        else LocalPhotoSlots.current?.Photos("interaction", current.id)
        ErrorNote(action.error)
        SheetActions("Save", { save() }, onDismiss, enabled = !action.busy)
        if (current != null) {
            LButton(
                if (confirmDelete) "Tap again to delete for good" else "Delete interaction",
                {
                    if (!confirmDelete) confirmDelete = true
                    else {
                        repo.deleteInteractionSoon(current.id)
                        onDismiss()
                    }
                },
                Modifier.fillMaxWidth(),
                variant = if (confirmDelete) Variant.Danger else Variant.Ghost,
                enabled = !action.busy,
            )
        }
    }
}
