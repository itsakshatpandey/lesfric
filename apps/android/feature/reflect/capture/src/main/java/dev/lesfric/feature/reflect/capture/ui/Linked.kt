package dev.lesfric.feature.reflect.capture.ui

import dev.lesfric.core.ui.unsaved
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.feature.reflect.capture.data.CaptureRepository
import dev.lesfric.feature.reflect.capture.data.Feeling
import dev.lesfric.feature.reflect.capture.data.Thought
import java.time.Instant
import java.time.ZoneId

private class Record(val at: Instant, val thought: Thought? = null, val feeling: Feeling? = null)

/** The thoughts and feelings about one event or interaction, newest first, under it in a list. */
@Composable
internal fun LinkedRecords(
    repo: CaptureRepository,
    zone: ZoneId,
    eventId: String?,
    interactionId: String?,
    personIds: List<String>,
) {
    val types = load(repo, "types") { repo.feelingTypes() }
    val all = load(repo, "everything") { repo.everything() }
    var adding by remember { mutableStateOf<String?>(null) }
    var editingThought by remember { mutableStateOf<Thought?>(null) }
    var editingFeeling by remember { mutableStateOf<Feeling?>(null) }

    val items = (
        all.data?.second.orEmpty()
            .filter { (eventId != null && eventId in it.eventIds) || (interactionId != null && interactionId in it.interactionIds) }
            .map { Record(Instant.parse(it.at), thought = it) } +
            all.data?.first.orEmpty()
                .filter { (eventId != null && eventId in it.eventIds) || (interactionId != null && interactionId in it.interactionIds) }
                .map { Record(Instant.parse(it.at), feeling = it) }
        ).sortedByDescending { it.at }
    val today = Dates.today(zone.id)

    Column(Modifier.fillMaxWidth().padding(start = 16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        ErrorNote(all.error ?: types.error)
        items.forEach { item ->
            val type = item.feeling?.let { f -> types.data?.firstOrNull { it.id == f.feelingTypeId } }
            val text = item.thought?.text ?: item.feeling?.note
            val day = item.at.atZone(zone).toLocalDate().toString()
            Column(
                Modifier.fillMaxWidth()
                    .unsaved(item.thought?.id ?: item.feeling?.id.orEmpty())
                    .clickable {
                        editingThought = item.thought
                        editingFeeling = item.feeling
                    }
                    .padding(vertical = 4.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (type != null) Dot(type.color, 10.dp)
                    Text(type?.name ?: if (item.feeling != null) "Feeling" else "Thought", style = Type.label.copy(color = Tokens.text, fontWeight = Type.heading.fontWeight))
                    Text(if (day == today) "Today" else Dates.short(day, today), style = Type.label)
                }
                if (!text.isNullOrBlank()) Text(text, style = Type.bodySmall, maxLines = 6, overflow = TextOverflow.Ellipsis)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            LButton("+  Thought", { adding = "thought" }, variant = Variant.Ghost)
            LButton("+  Feeling", { adding = "feeling" }, variant = Variant.Ghost)
        }
    }
    val events = listOfNotNull(eventId)
    val interactions = listOfNotNull(interactionId)
    if (adding == "thought") {
        ThoughtSheet(repo, zone, null, personIds, onDismiss = { adding = null }, initialEvents = events, initialInteractions = interactions)
    }
    if (adding == "feeling") {
        FeelingSheet(repo, zone, null, personIds, onDismiss = { adding = null }, initialEvents = events, initialInteractions = interactions)
    }
    editingThought?.let { ThoughtSheet(repo, zone, it, emptyList(), onDismiss = { editingThought = null }) }
    editingFeeling?.let { FeelingSheet(repo, zone, it, emptyList(), onDismiss = { editingFeeling = null }) }
}
