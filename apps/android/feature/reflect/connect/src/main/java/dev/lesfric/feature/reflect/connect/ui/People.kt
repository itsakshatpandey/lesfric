package dev.lesfric.feature.reflect.connect.ui

import dev.lesfric.core.ui.unsaved
import dev.lesfric.core.ui.Markdown
import dev.lesfric.core.ui.StatPanels
import androidx.compose.runtime.saveable.rememberSaveable
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.LocalDocumentSlots
import kotlinx.serialization.json.JsonArray
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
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
import dev.lesfric.core.ui.LocalPhotoSlots
import dev.lesfric.core.ui.DateField
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import dev.lesfric.feature.reflect.connect.data.ConnectRepository
import dev.lesfric.feature.reflect.connect.data.Person
import dev.lesfric.feature.reflect.connect.domain.minutesLabel
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

private fun daysAgo(date: String, today: String): String {
    val n = ChronoUnit.DAYS.between(LocalDate.parse(date), LocalDate.parse(today))
    return when {
        n <= 0 -> "today"
        n == 1L -> "yesterday"
        else -> "$n days ago"
    }
}

@Composable
internal fun PeopleList(repo: ConnectRepository, today: String, onOpen: (String) -> Unit) {
    val people = load(repo, "people") { repo.people() }
    var query by remember { mutableStateOf("") }
    var group by rememberSaveable { mutableStateOf("") }
    var sort by rememberSaveable { mutableStateOf("recent") }
    // Groups are free text, so "Friend" and "friend" are offered once.
    val groups = people.data.orEmpty().mapNotNull { it.group }.distinctBy { it.lowercase() }.sortedBy { it.lowercase() }
    val order: Comparator<Person> = when (sort) {
        "time" -> compareByDescending { it.totalMinutes }
        "longest" -> compareBy { it.lastSeen ?: "9999" }
        "name" -> compareBy { it.name.lowercase() }
        else -> compareByDescending { it.lastSeen.orEmpty() }
    }
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 40.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        people.error?.let {
            ErrorNote(it)
            LButton("Try again", people.retry)
        }
        if (people.data?.isEmpty() == true) {
            Text("Nobody here yet. Add the people in your life with + Person.", style = Type.bodySmall, modifier = Modifier.padding(vertical = 24.dp))
        }
        if (people.data.orEmpty().size > 6) LTextField("Search", query, { query = it })
        if (groups.isNotEmpty()) {
            Choice("Group", listOf("" to "All groups") + groups.map { it.lowercase() to it }, group) { group = it }
        }
        if (people.data.orEmpty().size > 1) {
            Choice("Sort", listOf("recent" to "Recently seen", "time" to "Most time", "longest" to "Longest since", "name" to "Name"), sort) { sort = it }
        }
        val needle = query.trim()
        people.data.orEmpty().filter { person ->
            (group.isEmpty() || person.group?.lowercase() == group) &&
                (needle.isEmpty() || listOf(person.name, person.group, person.from, person.metAt).any { it?.contains(needle, true) == true })
        }.sortedWith(order).forEach { person ->
            Row(
                Modifier.fillMaxWidth().unsaved(person.id).card().clickable { onOpen(person.id) }
                    .semantics { contentDescription = "Open ${person.name}" }
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Avatar(person.name)
                Column(Modifier.weight(1f)) {
                    Text(person.name, style = Type.body.copy(fontWeight = Type.heading.fontWeight), maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(
                        listOfNotNull(person.group, person.lastSeen?.let { "seen ${daysAgo(it, today)}" } ?: "no interactions yet").joinToString(" · "),
                        style = Type.label, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
                if (person.recentMinutes > 0) Text(minutesLabel(person.recentMinutes), style = Type.mono.copy(color = Tokens.text))
            }
        }
    }
}

@Composable
internal fun PersonSheet(repo: ConnectRepository, person: Person?, onDismiss: () -> Unit, onSaved: (Person) -> Unit = {}) {
    var name by remember { mutableStateOf(person?.name ?: "") }
    var group by remember { mutableStateOf(person?.group ?: "") }
    var from by remember { mutableStateOf(person?.from ?: "") }
    var metAt by remember { mutableStateOf(person?.metAt ?: "") }
    var dob by remember { mutableStateOf(person?.dob) }
    val action = rememberAction()
    Sheet(if (person == null) "New person" else "Edit ${person.name}", onDismiss) {
        LTextField("Name", name, { name = it })
        LTextField("Group (optional)", group, { group = it }, placeholder = "college")
        LTextField("From (optional)", from, { from = it }, placeholder = "Lucknow")
        LTextField("Met at (optional)", metAt, { metAt = it }, placeholder = "Orientation week")
        DateField("Birthday (optional)", dob) { dob = it }
        ErrorNote(action.error)
        SheetActions(if (person == null) "Add person" else "Save", {
            val body = buildJsonObject {
                put("name", name.trim())
                put("group", JsonPrimitive(group.trim().ifEmpty { null }))
                put("from", JsonPrimitive(from.trim().ifEmpty { null }))
                put("metAt", JsonPrimitive(metAt.trim().ifEmpty { null }))
                put("dob", JsonPrimitive(dob))
            }
            if (person != null) {
                repo.editPersonSoon(person, body)
                onDismiss()
            } else {
                // Their page opens next, which needs them to be there.
                var saved: Person? = null
                action.run(then = {
                    onDismiss()
                    saved?.let(onSaved)
                }) { saved = repo.savePerson(null, body) }
            }
        }, onDismiss, enabled = !action.busy && name.isNotBlank())
    }
}

/**
 * A markdown document, written in place with the block editor. It can only be read until it is
 * [ready]: writing on in an old copy would lose what was written since.
 */
@Composable
internal fun DocumentCard(title: String, key: String, value: String, startFrom: String?, ready: Boolean, boxed: Boolean = false, onSave: suspend (String) -> Unit) {
    val action = rememberAction()
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(title, style = Type.heading)
        if (ready && value.isBlank() && !startFrom.isNullOrBlank()) {
            LButton("Start from template", { action.run { onSave(startFrom) } }, enabled = !action.busy)
        }
        ErrorNote(action.error)
        // Where there is more on the page, a long text scrolls in a box of its own.
        Box(if (boxed) Modifier.heightIn(max = 420.dp).verticalScroll(rememberScrollState()) else Modifier) {
            if (ready) LocalDocumentSlots.current?.Editor(key, value, onSave)
            else Markdown(value)
        }
    }
}

@Composable
private fun Tile(label: String, value: String, modifier: Modifier) {
    Column(modifier.card().padding(horizontal = 16.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(label, style = Type.label, maxLines = 1)
        Text(value, style = Type.heading, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** What you last talked about with someone, and what you want to bring up next time. */
@Composable
private fun BeforeYouMeet(repo: ConnectRepository, person: Person, today: String) {
    val talked = load(repo, "talked-${person.id}") { repo.interactionsWith(person.id) }.data.orEmpty()
        .filter { !it.topic.isNullOrBlank() || !it.summary.isNullOrBlank() }.take(3)
    var text by remember(person.id) { mutableStateOf("") }
    fun save(items: List<String>) =
        repo.editPersonSoon(person, buildJsonObject { put("askNext", JsonArray(items.map(::JsonPrimitive))) })
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Last time", style = Type.heading)
        if (talked.isEmpty()) Text("Add a topic or summary to an interaction and it shows up here.", style = Type.bodySmall)
        talked.forEach {
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                it.date?.let { date -> Text(dev.lesfric.core.network.Dates.short(date, today), style = Type.label) }
                it.topic?.let { topic -> Text(topic, style = Type.body) }
                it.summary?.let { summary -> Text(summary, style = Type.bodySmall, maxLines = 4, overflow = TextOverflow.Ellipsis) }
            }
        }
    }
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("To ask next time", style = Type.heading)
        person.askNext.forEachIndexed { index, item ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(item, style = Type.body, modifier = Modifier.weight(1f))
                LButton("Done", { save(person.askNext.filterIndexed { i, _ -> i != index }) }, variant = Variant.Ghost)
            }
        }
        LTextField("Something to bring up", text, { text = it.take(300) }, placeholder = "How did the move go?")
        LButton("+  Add", {
            save(person.askNext + text.trim())
            text = ""
        }, enabled = text.isNotBlank())
    }
}

@Composable
internal fun PersonScreen(
    repo: ConnectRepository,
    id: String,
    today: String,
    onBack: () -> Unit,
    impressions: @Composable (personId: String, name: String) -> Unit,
    usualFeeling: @Composable (personId: String) -> String,
    history: @Composable (personId: String) -> Unit,
    onAddInteraction: () -> Unit,
) {
    BackHandler(onBack = onBack)
    var deleted by remember { mutableStateOf(false) }
    // A deleted person must not be fetched again on the way out.
    if (deleted) return
    val loaded = load(repo, "person-$id") { repo.person(id) }
    val template = load(repo, "template") { repo.template() }
    var editing by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    val action = rememberAction()

    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState())
            .padding(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 40.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowLeft, "Back to people", onBack)
            Text("People", style = Type.label, modifier = Modifier.weight(1f).padding(start = 6.dp))
            if (loaded.data != null) {
                IconTap(Icons.Rounded.Edit, "Edit person", { editing = true })
                IconTap(Icons.Rounded.Delete, "Delete person", { deleting = !deleting })
            }
        }
        loaded.error?.let {
            ErrorNote(it)
            LButton("Try again", loaded.retry)
        }
        val person = loaded.data ?: return@Column
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            Avatar(person.name, 64.dp)
            Column(Modifier.weight(1f)) {
                Text(person.name, style = Type.title.copy(fontSize = Type.title.fontSize * 0.8f))
                val birthday = person.dob?.let { "birthday " + LocalDate.parse(it).format(DateTimeFormatter.ofPattern("MMM d", Locale.US)) }
                val facts = listOfNotNull(person.group, person.from?.let { "from $it" }, person.metAt?.let { "met: $it" }, birthday)
                if (facts.isNotEmpty()) Text(facts.joinToString(" · "), style = Type.bodySmall)
            }
        }
        if (deleting) {
            Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Delete ${person.name}?", style = Type.heading)
                Text("Their notes and any interactions that were only with them will be deleted. Time entries, thoughts and feelings stay, without their name on them. This can’t be undone.", style = Type.bodySmall)
                ErrorNote(action.error)
                SheetActions("Delete", {
                    action.run(then = {
                        deleted = true
                        onBack()
                    }) { repo.deletePerson(id) }
                }, { deleting = false }, variant = Variant.Danger, enabled = !action.busy)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Tile("Time together", minutesLabel(person.totalMinutes), Modifier.weight(1f))
            Tile("Interactions", person.interactionCount.toString(), Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Tile("Last seen", person.lastSeen?.let { daysAgo(it, today) } ?: "Not yet", Modifier.weight(1f))
            Tile("Usually feels", usualFeeling(id), Modifier.weight(1f))
        }
        DocumentCard("Notes", "person-$id", person.document, template.data, loaded.checked, boxed = true) { text ->
            repo.savePerson(id, buildJsonObject { put("document", text) })
        }
        LocalPhotoSlots.current?.Photos("person", id)
        BeforeYouMeet(repo, person, today)
        impressions(id, person.name)
        StatPanels("person/$id")
        Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("History", style = Type.heading, modifier = Modifier.weight(1f))
            LButton("+  Interaction", onAddInteraction, variant = Variant.Primary)
        }
        history(id)
    }
    if (editing) loaded.data?.let { PersonSheet(repo, it, { editing = false }) }
}
