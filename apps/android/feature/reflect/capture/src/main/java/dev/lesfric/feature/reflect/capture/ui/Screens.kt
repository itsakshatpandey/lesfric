@file:OptIn(ExperimentalLayoutApi::class)

package dev.lesfric.feature.reflect.capture.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import dev.lesfric.feature.reflect.capture.data.CaptureRepository
import dev.lesfric.feature.reflect.capture.data.Feeling
import dev.lesfric.feature.reflect.capture.data.FeelingType
import dev.lesfric.feature.reflect.capture.data.Thought
import java.time.Instant
import java.time.ZoneId

/** Capture. For now it holds the user's list of feelings. */
@Composable
fun CaptureScreen(repo: CaptureRepository) {
    val types = load(repo, "types") { repo.feelingTypes() }
    var editing by remember { mutableStateOf<FeelingType?>(null) }
    var creating by remember { mutableStateOf(false) }
    val action = rememberAction()

    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState())
            .padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 40.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Capture", style = Type.title, modifier = Modifier.weight(1f))
            LButton("+  Feeling", { creating = true }, variant = Variant.Primary)
        }
        Label("Your feelings", Modifier.padding(start = 6.dp, top = 8.dp))
        ErrorNote(types.error ?: action.error)
        types.data.orEmpty().forEach { type ->
            Row(
                Modifier.fillMaxWidth().card().clickable { editing = type }
                    .semantics { contentDescription = "Edit ${type.name}" }
                    .padding(start = 18.dp, end = 8.dp, top = 6.dp, bottom = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Dot(type.color, 22.dp)
                Text(type.name, style = Type.body.copy(fontWeight = Type.heading.fontWeight), modifier = Modifier.weight(1f))
                Text(toneLabel(type.tone.toDouble()), style = Type.label)
                IconTap(Icons.Rounded.Delete, "Delete ${type.name}", { action.run { repo.deleteFeelingType(type.id) } }, filled = false)
            }
        }
        if (types.data?.isEmpty() == true) {
            Text("You have no feelings yet. Tap any of these to add it, or make your own.", style = Type.bodySmall)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                starterFeelings.forEach { starter ->
                    Chip(starter.name, false, { action.run { repo.saveFeelingType(null, starter.body()) } }, starter.color)
                }
            }
        }
    }
    if (creating) FeelingTypeSheet(repo, null, { creating = false })
    editing?.let { FeelingTypeSheet(repo, it, { editing = null }) }
}

private class Impression(val at: Instant, val thought: Thought? = null, val feeling: Feeling? = null)

/** Thoughts and feelings about one person, newest first, with buttons to add more. */
@Composable
fun Impressions(repo: CaptureRepository, timezone: String, personId: String, name: String) {
    val zone = remember(timezone) { ZoneId.of(timezone) }
    val types = load(repo, "types") { repo.feelingTypes() }
    val feelings = load(repo, "feelings-$personId") { repo.feelings(personId) }
    val thoughts = load(repo, "thoughts-$personId") { repo.thoughts(personId) }
    var addingThought by remember { mutableStateOf(false) }
    var addingFeeling by remember { mutableStateOf(false) }
    var editingThought by remember { mutableStateOf<Thought?>(null) }
    var editingFeeling by remember { mutableStateOf<Feeling?>(null) }

    val items = (
        thoughts.data.orEmpty().map { Impression(Instant.parse(it.at), thought = it) } +
            feelings.data.orEmpty().map { Impression(Instant.parse(it.at), feeling = it) }
        ).sortedByDescending { it.at }
    val today = Dates.today(timezone)

    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Impressions", style = Type.heading)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            LButton("+  Thought", { addingThought = true }, Modifier.weight(1f))
            LButton("+  Feeling", { addingFeeling = true }, Modifier.weight(1f))
        }
        ErrorNote(feelings.error ?: thoughts.error ?: types.error)
        if (feelings.data != null && thoughts.data != null && items.isEmpty()) {
            Text("Thoughts and feelings about $name will show up here.", style = Type.bodySmall)
        }
        items.forEach { item ->
            val type = item.feeling?.let { f -> types.data?.firstOrNull { it.id == f.feelingTypeId } }
            val text = item.thought?.text ?: item.feeling?.note
            Column(
                Modifier.fillMaxWidth()
                    .clickable {
                        editingThought = item.thought
                        editingFeeling = item.feeling
                    }
                    .padding(vertical = 6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (type != null) Dot(type.color, 11.dp)
                    Text(type?.name ?: "Thought", style = Type.label.copy(color = Tokens.text, fontWeight = Type.heading.fontWeight))
                    val day = item.at.atZone(zone).toLocalDate().toString()
                    Text(if (day == today) "Today" else Dates.short(day, today), style = Type.label)
                }
                if (!text.isNullOrBlank()) Text(text, style = Type.body, maxLines = 8, overflow = TextOverflow.Ellipsis)
            }
        }
    }
    if (addingThought) ThoughtSheet(repo, null, listOf(personId)) { addingThought = false }
    if (addingFeeling) FeelingSheet(repo, zone, null, listOf(personId)) { addingFeeling = false }
    editingThought?.let { ThoughtSheet(repo, it, listOf(personId)) { editingThought = null } }
    editingFeeling?.let { FeelingSheet(repo, zone, it, listOf(personId)) { editingFeeling = null } }
}

/** How the feelings logged about a person average out, in words. */
@Composable
fun usualFeeling(repo: CaptureRepository, personId: String): String {
    val types = load(repo, "types") { repo.feelingTypes() }
    val feelings = load(repo, "feelings-$personId") { repo.feelings(personId) }
    val found = feelings.data.orEmpty().mapNotNull { f -> types.data?.firstOrNull { it.id == f.feelingTypeId }?.tone }
    return if (found.isEmpty()) "No feelings yet" else toneLabel(found.average())
}
