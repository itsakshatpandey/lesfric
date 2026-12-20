@file:OptIn(ExperimentalLayoutApi::class)

package dev.lesfric.feature.reflect.connect.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material3.Icon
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
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.PeopleLink
import dev.lesfric.core.ui.Shape
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.feature.reflect.connect.data.ConnectRepository
import dev.lesfric.feature.reflect.connect.domain.mediums
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** Chooses people, with search, and creates a person on the spot if they aren't in the list. */
@Composable
internal fun PeoplePicker(repo: ConnectRepository, label: String, value: List<String>, onChange: (List<String>) -> Unit) {
    var open by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    val people = load(repo, "people") { repo.people() }
    val action = rememberAction()
    val names = value.mapNotNull { id -> people.data?.firstOrNull { it.id == id }?.name }

    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Label(label)
        Row(
            Modifier.fillMaxWidth().heightIn(min = 48.dp).border(1.dp, Tokens.lineStrong, Shape)
                .clickable { open = !open }.semantics { contentDescription = "Choose people" }
                .padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                if (names.isEmpty()) "Nobody" else names.joinToString(", "),
                style = Type.body.copy(color = if (names.isEmpty()) Tokens.text3 else Tokens.text),
                modifier = Modifier.weight(1f),
            )
            Icon(Icons.Rounded.KeyboardArrowDown, null, tint = Tokens.text2)
        }
        if (open) {
            val needle = query.trim()
            val shown = people.data.orEmpty().filter { needle.isEmpty() || it.name.contains(needle, true) }
            Column(
                Modifier.fillMaxWidth().background(Tokens.surface, Shape).border(1.dp, Tokens.line, Shape).padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                LTextField("Search or add a person", query, { query = it })
                Column(Modifier.heightIn(max = 240.dp).verticalScroll(rememberScrollState())) {
                    shown.forEach { person ->
                        val on = person.id in value
                        Row(
                            Modifier.fillMaxWidth().heightIn(min = 52.dp)
                                .clickable { onChange(if (on) value - person.id else value + person.id) }
                                .padding(horizontal = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Avatar(person.name, 34.dp)
                            Text(person.name, style = Type.body, modifier = Modifier.weight(1f))
                            if (on) Icon(Icons.Rounded.Check, "Selected", tint = Tokens.text)
                        }
                    }
                }
                ErrorNote(action.error ?: people.error)
                if (needle.isNotEmpty() && people.data?.none { it.name.equals(needle, true) } == true) {
                    LButton("+  Add “$needle” as a new person", {
                        var created: String? = null
                        action.run(then = {
                            created?.let { onChange(value + it) }
                            query = ""
                        }) {
                            created = repo.savePerson(null, buildJsonObject { put("name", needle) }).id
                        }
                    }, enabled = !action.busy)
                }
                LButton("Done", {
                    open = false
                    query = ""
                }, Modifier.fillMaxWidth(), variant = Variant.Primary)
            }
        }
    }
}

/** Every way of interacting there is to pick: the built-in ones and the user's own. */
@Composable
internal fun mediumOptions(repo: ConnectRepository): List<Pair<String, String>> =
    mediums + load(repo, "mediums") { repo.mediums() }.data.orEmpty().map { it.id to it.name }

/** Adds a medium of the user's own, or renames one that is tapped. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MediumManager(repo: ConnectRepository, onCreated: (String) -> Unit, onClose: () -> Unit) {
    val own = load(repo, "mediums") { repo.mediums() }
    var editing by remember { mutableStateOf<String?>(null) }
    var name by remember { mutableStateOf("") }
    val action = rememberAction()
    Column(
        Modifier.fillMaxWidth().background(Tokens.surface, Shape).border(1.dp, Tokens.line, Shape).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (own.data.orEmpty().isNotEmpty()) {
            Label("Tap one of yours to rename it")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                own.data.orEmpty().forEach { medium ->
                    Chip(medium.name, editing == medium.id, {
                        val off = editing == medium.id
                        editing = if (off) null else medium.id
                        name = if (off) "" else medium.name
                    })
                }
            }
        }
        LTextField(if (editing == null) "New medium" else "New name", name, { name = it })
        ErrorNote(action.error ?: own.error)
        LButton(if (editing == null) "Add" else "Rename", {
            val id = editing
            var saved: String? = null
            action.run(then = {
                name = ""
                editing = null
                if (id == null) saved?.let(onCreated)
            }) { saved = repo.saveMedium(id, name.trim()).id }
        }, Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = !action.busy && name.isNotBlank())
        LButton("Close", onClose, Modifier.fillMaxWidth(), variant = Variant.Ghost)
    }
}

/** How it happened, and behind "more" the topic and the reason. */
@Composable
internal fun DetailFields(repo: ConnectRepository, personIds: List<String>, value: PeopleLink, onChange: (PeopleLink) -> Unit) {
    val people = load(repo, "people") { repo.people() }
    val starters = listOf("me" to "Me") + personIds.mapNotNull { id -> people.data?.firstOrNull { it.id == id }?.let { id to it.name } }
    var more by remember { mutableStateOf(value.topic != null || value.reason != null) }
    var managing by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Label("How")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            mediumOptions(repo).forEach { (id, label) ->
                Chip(label, value.medium == id, { onChange(value.copy(medium = if (value.medium == id) null else id)) })
            }
        }
        if (managing) {
            MediumManager(repo, onCreated = {
                onChange(value.copy(medium = it))
                managing = false
            }, onClose = { managing = false })
        } else {
            LButton("Add or rename mediums", { managing = true }, variant = Variant.Ghost)
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Label("Initiated by")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            starters.forEach { (id, label) ->
                val on = id in value.initiatedBy
                Chip(label, on, { onChange(value.copy(initiatedBy = if (on) value.initiatedBy - id else value.initiatedBy + id)) })
            }
        }
    }
    if (more) {
        LTextField("Topic (optional)", value.topic ?: "", { onChange(value.copy(topic = it.ifEmpty { null })) })
        LTextField("Reason (optional)", value.reason ?: "", { onChange(value.copy(reason = it.ifEmpty { null })) })
    } else {
        LButton("More: topic, reason", { more = true }, variant = Variant.Ghost)
    }
}
