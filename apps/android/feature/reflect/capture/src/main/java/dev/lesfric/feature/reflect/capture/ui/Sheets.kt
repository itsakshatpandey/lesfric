@file:OptIn(ExperimentalLayoutApi::class)

package dev.lesfric.feature.reflect.capture.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.DateField
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.LocalPeopleSlots
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.feature.reflect.capture.data.CaptureRepository
import dev.lesfric.feature.reflect.capture.data.Feeling
import dev.lesfric.feature.reflect.capture.data.FeelingType
import dev.lesfric.feature.reflect.capture.data.Thought
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

@Composable
internal fun Chip(text: String, on: Boolean, onClick: () -> Unit, color: String? = null) {
    Row(
        Modifier.heightIn(min = 42.dp)
            .background(if (on) Tokens.signal else Tokens.surface, Pill)
            .border(1.dp, if (on) Tokens.signal else Tokens.line, Pill)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (color != null) Dot(color, 12.dp)
        Text(text, style = Type.bodySmall.copy(color = if (on) Tokens.onSignal else Tokens.text, fontWeight = Type.heading.fontWeight))
    }
}

internal fun Starter.body(): JsonObject = buildJsonObject {
    put("name", name)
    put("color", color)
    put("tone", tone)
}

/** Name, colour and tone of one of the user's feelings. */
@Composable
internal fun FeelingTypeSheet(
    repo: CaptureRepository,
    type: FeelingType?,
    onDismiss: () -> Unit,
    onSaved: (FeelingType) -> Unit = {},
) {
    var name by remember { mutableStateOf(type?.name ?: "") }
    var color by remember { mutableStateOf(type?.color ?: swatches.first()) }
    var tone by remember { mutableIntStateOf(type?.tone ?: 0) }
    val action = rememberAction()
    Sheet(if (type == null) "New feeling" else "Edit feeling", onDismiss) {
        LTextField("Name", name, { name = it }, placeholder = "Inspired")
        Label("Colour")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            swatches.forEach { hex ->
                Box(
                    Modifier.size(44.dp)
                        .border(2.dp, if (hex.equals(color, ignoreCase = true)) Tokens.signal else Tokens.bg, CircleShape)
                        .clickable { color = hex }
                        .semantics { contentDescription = "Colour $hex" },
                    contentAlignment = Alignment.Center,
                ) { Dot(hex, 34.dp) }
            }
        }
        Label("How does it usually feel?")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            tones.forEach { (value, label) -> Chip(label, value == tone, { tone = value }) }
        }
        ErrorNote(action.error)
        SheetActions(
            if (type == null) "Add feeling" else "Save",
            {
                var saved: FeelingType? = null
                action.run(then = {
                    saved?.let(onSaved)
                    onDismiss()
                }) {
                    saved = repo.saveFeelingType(type?.id, buildJsonObject {
                        put("name", name.trim())
                        put("color", color)
                        put("tone", tone)
                    })
                }
            },
            onDismiss, enabled = !action.busy && name.isNotBlank(),
        )
    }
}

private fun ids(values: List<String>) = JsonArray(values.map(::JsonPrimitive))

/** Logs how you feel about someone, using the user's own list of feelings. */
@Composable
internal fun FeelingSheet(
    repo: CaptureRepository,
    zone: ZoneId,
    feeling: Feeling?,
    initialPeople: List<String>,
    onDismiss: () -> Unit,
) {
    val today = remember { LocalDate.now(zone).toString() }
    val originalDate = remember { feeling?.let { Instant.parse(it.at).atZone(zone).toLocalDate().toString() } ?: today }
    val types = load(repo, "types") { repo.feelingTypes() }
    var typeId by remember { mutableStateOf(feeling?.feelingTypeId) }
    var note by remember { mutableStateOf(feeling?.note ?: "") }
    var date by remember { mutableStateOf(originalDate) }
    var personIds by remember { mutableStateOf(feeling?.personIds ?: initialPeople) }
    var creating by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    val action = rememberAction()

    fun save() {
        val id = typeId
        if (id == null) {
            action.error = "Choose a feeling"
            return
        }
        if (date > today) {
            action.error = "That day hasn’t happened yet"
            return
        }
        val body = buildJsonObject {
            put("feelingTypeId", id)
            put("note", JsonPrimitive(note.trim().ifEmpty { null }))
            put("personIds", ids(personIds))
            // A new day without a time is taken as noon; today is taken as now.
            if (date != originalDate) {
                val at = if (date == today) Instant.now() else LocalDate.parse(date).atTime(12, 0).atZone(zone).toInstant()
                put("at", at.toString())
            }
        }
        action.run(then = onDismiss) { repo.saveFeeling(feeling?.id, body) }
    }

    Sheet(if (feeling == null) "How do you feel?" else "Edit feeling", onDismiss) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            types.data.orEmpty().forEach { type ->
                Chip(type.name, type.id == typeId, {
                    typeId = type.id
                    action.error = null
                }, type.color)
            }
            Chip("+  New feeling", false, { creating = true })
        }
        if (types.data?.isEmpty() == true) {
            Text("Your list is empty. Tap any of these to add it, or make your own.", style = Type.bodySmall)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                starterFeelings.forEach { starter ->
                    Chip(starter.name, false, { action.run { repo.saveFeelingType(null, starter.body()) } }, starter.color)
                }
            }
        }
        LTextField("Why? (optional)", note, { note = it }, singleLine = false, minLines = 2)
        DateField("On", date) { if (it != null) date = it }
        LocalPeopleSlots.current?.Picker("About", personIds) { personIds = it }
        ErrorNote(action.error ?: types.error)
        SheetActions("Save", { save() }, onDismiss, enabled = !action.busy)
        if (feeling != null) {
            LButton(
                if (confirmDelete) "Tap again to delete for good" else "Delete feeling",
                {
                    if (!confirmDelete) confirmDelete = true
                    else action.run(then = onDismiss) { repo.deleteFeeling(feeling.id) }
                },
                variant = if (confirmDelete) Variant.Danger else Variant.Ghost,
                enabled = !action.busy,
            )
        }
    }
    if (creating) FeelingTypeSheet(repo, null, { creating = false }, onSaved = { typeId = it.id })
}

@Composable
internal fun ThoughtSheet(
    repo: CaptureRepository,
    thought: Thought?,
    initialPeople: List<String>,
    onDismiss: () -> Unit,
) {
    var text by remember { mutableStateOf(thought?.text ?: "") }
    var personIds by remember { mutableStateOf(thought?.personIds ?: initialPeople) }
    var confirmDelete by remember { mutableStateOf(false) }
    val action = rememberAction()
    Sheet(if (thought == null) "New thought" else "Edit thought", onDismiss) {
        LTextField("What’s on your mind?", text, { text = it }, singleLine = false, minLines = 4)
        LocalPeopleSlots.current?.Picker("About", personIds) { personIds = it }
        ErrorNote(action.error)
        SheetActions("Save", {
            action.run(then = onDismiss) {
                repo.saveThought(thought?.id, buildJsonObject {
                    put("text", text.trim())
                    put("personIds", ids(personIds))
                })
            }
        }, onDismiss, enabled = !action.busy && text.isNotBlank())
        if (thought != null) {
            LButton(
                if (confirmDelete) "Tap again to delete for good" else "Delete thought",
                {
                    if (!confirmDelete) confirmDelete = true
                    else action.run(then = onDismiss) { repo.deleteThought(thought.id) }
                },
                variant = if (confirmDelete) Variant.Danger else Variant.Ghost,
                enabled = !action.busy,
            )
        }
    }
}
