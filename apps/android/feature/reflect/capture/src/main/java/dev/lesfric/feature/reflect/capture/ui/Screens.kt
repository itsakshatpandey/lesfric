@file:OptIn(ExperimentalLayoutApi::class)

package dev.lesfric.feature.reflect.capture.ui

import dev.lesfric.core.ui.LocalWeekGraphs
import dev.lesfric.core.network.weekPeriod
import dev.lesfric.core.ui.unsaved
import dev.lesfric.core.network.isNew
import androidx.compose.runtime.mutableIntStateOf
import dev.lesfric.core.ui.PeriodPicker
import dev.lesfric.core.network.Period
import dev.lesfric.core.network.FIRST_DATE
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
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.saveable.rememberSaveable
import dev.lesfric.core.ui.CaptureRequest
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.LocalPeopleSlots
import dev.lesfric.core.ui.Markdown
import dev.lesfric.core.ui.Place
import dev.lesfric.core.ui.SceneTitle
import dev.lesfric.core.ui.Tabs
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

private val tabs = listOf("feelings", "thoughts", "to act on", "events", "journal", "plans", "progress", "categories")

private class Row2(
    val key: String,
    val date: String,
    val title: String,
    val text: String?,
    val color: String?,
    val open: CaptureRequest,
    val people: List<String> = emptyList(),
    val type: FeelingType? = null,
    val goals: List<String> = emptyList(),
)

/** Capture: feelings, thoughts, events, the category journal, plans and progress. */
@Composable
fun CaptureScreen(repo: CaptureRepository, timezone: String) {
    val zone = remember(timezone) { ZoneId.of(timezone) }
    val today = Dates.today(timezone)
    var unit by rememberSaveable { mutableStateOf("week") }
    var offset by rememberSaveable { mutableIntStateOf(0) }
    val period = Period(unit, offset)
    var typeId by rememberSaveable { mutableStateOf<String?>(null) }
    var people by remember { mutableStateOf(emptyList<String>()) }
    var goalId by rememberSaveable { mutableStateOf("") }
    var categoryId by rememberSaveable { mutableStateOf("") }
    var tab by rememberSaveable { mutableStateOf(tabs.first()) }
    var search by rememberSaveable { mutableStateOf("") }
    var request by remember { mutableStateOf<CaptureRequest?>(null) }
    val slots = remember(repo, timezone) { captureSlots(repo, timezone) }
    fun dayOf(at: String) = Instant.parse(at).atZone(zone).toLocalDate().toString()
    // Feelings and thoughts are looked at over a chosen period; the rest over the last year.
    val dated = tab == "feelings" || tab == "thoughts"
    val span = period.span(today)
    val from = if (dated) span?.from ?: FIRST_DATE else Dates.addDays(today, -364L)
    val to = if (dated) span?.to ?: today else today
    val categories = load(repo, "categories") { repo.categories() }
    val active = categories.data.orEmpty().let { all -> all.filter { !it.archived }.ifEmpty { all } }
    val category = categories.data.orEmpty().firstOrNull { it.id == categoryId } ?: active.firstOrNull()

    val loaded = load(repo, Triple(tab, from, to)) {
        when (tab) {
            "feelings" -> {
                val types = repo.feelingTypes().associateBy { it.id }
                repo.feelingsIn(from, to).sortedByDescending { Instant.parse(it.at) }.map {
                    val type = types[it.feelingTypeId]
                    val text = listOfNotNull(it.note, it.outcome?.let { o -> "How it turned out: $o" }).joinToString("\n")
                    Row2(it.id, dayOf(it.at), type?.name ?: "Feeling", text, type?.color, CaptureRequest("feeling", it.id, dayOf(it.at)), it.personIds, type)
                }
            }
            "thoughts" -> repo.thoughtsIn(from, to).sortedByDescending { Instant.parse(it.at) }
                .map { Row2(it.id, dayOf(it.at), "Thought", it.text, null, CaptureRequest("thought", it.id, dayOf(it.at)), it.personIds) }
            "events" -> repo.events(from, to).sortedByDescending { Instant.parse(it.at) }
                .map { Row2(it.id, dayOf(it.at), "Event", it.description, null, CaptureRequest("event", it.id, dayOf(it.at))) }
            "journal" -> repo.journals(from, to).sortedByDescending { it.date }
                .map { Row2(it.id, it.date, it.categoryId, it.body, null, CaptureRequest("journal", it.categoryId, it.date)) }
            "plans" -> repo.plans(from, to).sortedByDescending { it.date }
                .map { Row2(it.id, it.date, "Plan", it.text, null, CaptureRequest("plan", date = it.date)) }
            "progress" -> {
                val names = repo.goals().associate { it.id to it.name }
                repo.progress(from, to).sortedByDescending { it.date }.map {
                    val goals = it.goalIds.mapNotNull(names::get).joinToString(", ")
                    Row2(it.id, it.date, goals.ifEmpty { "Progress" }, it.text, null, CaptureRequest("progress", it.id, it.date), goals = it.goalIds)
                }
            }
            else -> emptyList()
        }
    }
    val kind = mapOf("feelings" to "feeling", "thoughts" to "thought", "events" to "event", "journal" to "journal", "plans" to "plan", "progress" to "progress")[tab]
    val goals = load(repo, "goals") { repo.goals() }
    // The person filter first: the chart and the counts are about whoever is chosen.
    val about = loaded.data.orEmpty().filter { !dated || people.isEmpty() || it.people.any(people::contains) }
    val rows = about.filter { row ->
        (search.isBlank() || row.text.orEmpty().contains(search.trim(), true) || row.title.contains(search.trim(), true)) &&
            (tab != "feelings" || typeId == null || row.type?.id == typeId) &&
            (tab != "progress" || goalId.isEmpty() || goalId in row.goals) &&
            (tab != "journal" || row.title == category?.id)
    }

    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState())
            .padding(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 40.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SceneTitle(Place.Lake, "Capture", "What it was like")
        Tabs(tabs, tab, {
            tab = it
            search = ""
            people = emptyList()
        })
        if (tab == "categories") {
            FeelingCategories(repo)
        } else if (tab == "to act on") {
            ToActList(repo, zone)
        } else {
            LButton("+  New ${kind.orEmpty()}", {
                request = CaptureRequest(kind.orEmpty(), category?.id.takeIf { tab == "journal" })
            }, Modifier.fillMaxWidth(), variant = Variant.Primary)
            if (dated) {
                PeriodPicker(listOf("week", "month", "year", "all time"), unit, period.label(today), offset < 0, { unit = it; offset = 0 }, if (period.steps) { step -> offset += step } else null)
                LocalPeopleSlots.current?.Picker("About", people) { people = it }
            }
            if (tab == "feelings") {
                Patterns(repo, period, zone, today, people, typeId) { typeId = it }
                if (unit == "week") span?.let { LocalWeekGraphs.current?.Feelings(it.from) }
            }
            if (tab == "journal") {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    categories.data.orEmpty().forEach {
                        Chip(if (it.archived) "${it.name} (archived)" else it.name, it.id == category?.id, { categoryId = it.id })
                    }
                }
            }
            if (tab == "progress" && goals.data.orEmpty().isNotEmpty()) {
                Choice("Goal", listOf("" to "All goals") + goals.data.orEmpty().map { it.id to it.name }, goalId) { goalId = it }
            }
            if (loaded.data.orEmpty().size > 6) LTextField("Search", search, { search = it })
            ErrorNote(loaded.error)
            if (loaded.data != null && rows.isEmpty()) Text("Nothing here yet.", style = Type.bodySmall, modifier = Modifier.padding(8.dp))
            rows.forEach { row -> key(row.key) {
                Column(
                    Modifier.fillMaxWidth().unsaved(row.key).card().clickable { request = row.open }.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        row.color?.let { Dot(it, 11.dp) }
                        Text(if (tab == "journal") category?.name.orEmpty() else row.title, style = Type.label.copy(color = Tokens.text, fontWeight = Type.strong), modifier = Modifier.weight(1f))
                        Text(if (row.date == today) "Today" else Dates.short(row.date, today), style = Type.label)
                    }
                    if (tab == "journal") Markdown(row.text.orEmpty())
                    else if (!row.text.isNullOrBlank()) Text(row.text, style = Type.body, maxLines = 8, overflow = TextOverflow.Ellipsis)
                }
                if (tab == "events" && !isNew(row.key)) slots.Linked(row.key, null, emptyList())
            } }
        }
    }
    request?.let { slots.Form(it) { request = null } }
}

/** The feeling statistics of the week starting on [week], inside the week review. */
@Composable
fun WeekFeelingStats(repo: CaptureRepository, timezone: String, week: String) {
    val zone = remember(timezone) { ZoneId.of(timezone) }
    val today = Dates.today(timezone)
    var people by remember { mutableStateOf(emptyList<String>()) }
    var typeId by remember { mutableStateOf<String?>(null) }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        LocalPeopleSlots.current?.Picker("About", people) { people = it }
        Patterns(repo, weekPeriod(week, today), zone, today, people, typeId) { typeId = it }
        LocalWeekGraphs.current?.Feelings(week)
    }
}

/** The statistics for the feelings of [period], about [people] if any are chosen. */
@Composable
private fun Patterns(
    repo: CaptureRepository,
    period: Period,
    zone: ZoneId,
    today: String,
    people: List<String>,
    selected: String?,
    onSelect: (String?) -> Unit,
) {
    val span = period.span(today)
    val before = period.previous(today)
    val loaded = load(repo, "patterns" to (span to before)) {
        Triple(
            repo.feelingTypes().associateBy { it.id },
            repo.feelingsIn(span?.from ?: FIRST_DATE, span?.to ?: today),
            before?.let { repo.feelingsIn(it.from, it.to) }.orEmpty(),
        )
    }
    val (types, now, then) = loaded.data ?: return
    fun about(list: List<Feeling>) = list.filter { f -> people.isEmpty() || f.personIds.any(people::contains) }
    val felt = about(now)
    if (felt.isEmpty()) return
    // All time starts at the first feeling rather than the date asked from.
    val from = span?.from ?: felt.minOf { Instant.parse(it.at) }.atZone(zone).toLocalDate().toString()
    val stats = remember(felt, then, types, from, people) {
        feelingStats(felt, about(then), types.mapValues { it.value.tone }, from, span?.to ?: today, zone)
    }
    FeelingPatterns(stats, types, today, before != null, selected, onSelect)
}

@Composable
private fun FeelingCategories(repo: CaptureRepository) {
    val types = load(repo, "types") { repo.feelingTypes() }
    var editing by remember { mutableStateOf<FeelingType?>(null) }
    var creating by remember { mutableStateOf(false) }
    val action = rememberAction()
    LButton("+  New category", { creating = true }, Modifier.fillMaxWidth(), variant = Variant.Primary)
    ErrorNote(types.error ?: action.error)
    types.data.orEmpty().forEach { type ->
        Row(
            Modifier.fillMaxWidth().unsaved(type.id).card().clickable { editing = type }
                .semantics { contentDescription = "Edit ${type.name}" }
                .padding(start = 18.dp, end = 8.dp, top = 6.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Dot(type.color, 22.dp)
            Text(type.name, style = Type.body.copy(fontWeight = Type.strong), modifier = Modifier.weight(1f))
            Text("${toneLabel(type.tone.toDouble())} · ${toneNumber(type.tone)}", style = Type.label)
            IconTap(Icons.Rounded.Delete, "Delete ${type.name}", { repo.deleteFeelingTypeSoon(type) }, filled = false)
        }
    }
    if (types.data?.isEmpty() == true) {
        Text("You have no feeling categories yet. Tap any of these to add it, or make your own.", style = Type.bodySmall)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            starterFeelings.forEach { starter ->
                Chip(starter.name, false, { action.run { repo.saveFeelingType(null, starter.body()) } }, starter.color)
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
                    .unsaved(item.thought?.id ?: item.feeling?.id.orEmpty())
                    .clickable {
                        editingThought = item.thought
                        editingFeeling = item.feeling
                    }
                    .padding(vertical = 6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (type != null) Dot(type.color, 11.dp)
                    Text(type?.name ?: "Thought", style = Type.label.copy(color = Tokens.text, fontWeight = Type.strong))
                    val day = item.at.atZone(zone).toLocalDate().toString()
                    Text(if (day == today) "Today" else Dates.short(day, today), style = Type.label)
                }
                if (!text.isNullOrBlank()) Text(text, style = Type.body, maxLines = 8, overflow = TextOverflow.Ellipsis)
            }
        }
    }
    if (addingThought) ThoughtSheet(repo, zone, null, listOf(personId), onDismiss = { addingThought = false })
    if (addingFeeling) FeelingSheet(repo, zone, null, listOf(personId), onDismiss = { addingFeeling = false })
    editingThought?.let { ThoughtSheet(repo, zone, it, listOf(personId), onDismiss = { editingThought = null }) }
    editingFeeling?.let { FeelingSheet(repo, zone, it, listOf(personId), onDismiss = { editingFeeling = null }) }
}

/** How the feelings logged about a person average out, in words. */
@Composable
fun usualFeeling(repo: CaptureRepository, personId: String): String {
    val types = load(repo, "types") { repo.feelingTypes() }
    val feelings = load(repo, "feelings-$personId") { repo.feelings(personId) }
    val found = feelings.data.orEmpty().mapNotNull { f -> types.data?.firstOrNull { it.id == f.feelingTypeId }?.tone }
    return if (found.isEmpty()) "No feelings yet" else toneLabel(found.average())
}
