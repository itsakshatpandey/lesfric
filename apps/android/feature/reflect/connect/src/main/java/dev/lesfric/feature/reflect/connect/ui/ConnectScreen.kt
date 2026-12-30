@file:OptIn(ExperimentalLayoutApi::class)

package dev.lesfric.feature.reflect.connect.ui

import dev.lesfric.core.ui.unsaved
import dev.lesfric.core.network.isNew
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.runtime.key
import dev.lesfric.core.ui.LocalCaptureSlots

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.PeopleLink
import dev.lesfric.core.ui.PeopleSlots
import dev.lesfric.core.ui.Segmented
import dev.lesfric.core.ui.Tabs
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import dev.lesfric.feature.reflect.connect.data.ConnectRepository
import dev.lesfric.feature.reflect.connect.data.Interaction
import dev.lesfric.feature.reflect.connect.domain.clock
import dev.lesfric.feature.reflect.connect.domain.day
import dev.lesfric.feature.reflect.connect.domain.duration
import dev.lesfric.feature.reflect.connect.domain.initiatedLabel
import dev.lesfric.feature.reflect.connect.domain.mediumLabel
import dev.lesfric.feature.reflect.connect.domain.minutesOf
import dev.lesfric.feature.reflect.connect.domain.mondayOf
import dev.lesfric.feature.reflect.connect.domain.nameList
import java.time.Instant
import java.time.ZoneId

/** Opens the editor for a time entry, which belongs to Chronicle. */
typealias EntryEditor = @Composable (id: String, date: String, onClose: () -> Unit) -> Unit

/** Connect's UI as other features see it. */
fun peopleSlots(repo: ConnectRepository, timezone: String, entryEditor: EntryEditor): PeopleSlots = object : PeopleSlots {
    @Composable
    override fun DayInteractions(date: String) =
        DayRows(repo, ZoneId.of(timezone), Dates.today(timezone), date, entryEditor)

    @Composable
    override fun Picker(label: String, value: List<String>, onChange: (List<String>) -> Unit) =
        PeoplePicker(repo, label, value, onChange)

    @Composable
    override fun EntryFields(value: PeopleLink, onChange: (PeopleLink) -> Unit) {
        PeoplePicker(repo, "With", value.personIds) {
            // The details only mean something while there is someone on the entry.
            onChange(if (it.isEmpty()) PeopleLink() else value.copy(personIds = it))
        }
        if (value.personIds.isNotEmpty()) DetailFields(repo, value.personIds, value, onChange)
    }

    @Composable
    override fun InteractionPicker(personIds: List<String>, value: List<String>, onChange: (List<String>, List<String>) -> Unit) =
        InteractionChips(repo, ZoneId.of(timezone), personIds, value, onChange)

    @Composable
    override fun Names(label: String, personIds: List<String>) {
        if (personIds.isEmpty()) return
        val people = load(repo, "people") { repo.people() }
        val names = personIds.mapNotNull { id -> people.data?.firstOrNull { it.id == id }?.name }
        dev.lesfric.core.ui.Fact(label, names.joinToString(", "))
    }

    @Composable
    override fun TrackerAction(date: String, onDone: () -> Unit) {
        var open by remember { mutableStateOf(false) }
        LButton("+  Interaction", { open = true })
        if (open) InteractionSheet(repo, ZoneId.of(timezone), Opened.Create(date)) {
            open = false
            onDone()
        }
    }
}

/** Where a tap on an interaction leads: its own form, or Chronicle's if it is a time entry. */
@Composable
private fun OpenedSheet(repo: ConnectRepository, zone: ZoneId, opened: Opened, entryEditor: EntryEditor, onClose: () -> Unit) {
    val item = (opened as? Opened.Edit)?.interaction
    if (item?.kind == "entry") entryEditor(item.id, item.day(zone), onClose)
    else InteractionSheet(repo, zone, opened, onClose)
}

@Composable
fun ConnectScreen(
    repo: ConnectRepository,
    timezone: String,
    entryEditor: EntryEditor,
    impressions: @Composable (personId: String, name: String) -> Unit,
    usualFeeling: @Composable (personId: String) -> String,
) {
    val zone = remember(timezone) { ZoneId.of(timezone) }
    val today = Dates.today(timezone)
    var section by rememberSaveable { mutableStateOf("interactions") }
    var personId by rememberSaveable { mutableStateOf<String?>(null) }
    var opened by remember { mutableStateOf<Opened?>(null) }
    var addingPerson by remember { mutableStateOf(false) }
    val wanted by repo.openRequest.collectAsState()
    LaunchedEffect(wanted) {
        wanted?.let {
            personId = it
            repo.requestOpen(null)
        }
    }

    val open = personId
    if (open != null) {
        PersonScreen(
            repo, open, today,
            onBack = { personId = null },
            impressions = impressions,
            usualFeeling = usualFeeling,
            history = { id -> History(repo, zone, today, id) { opened = it } },
            onAddInteraction = { opened = Opened.Create(today, personIds = listOf(open)) },
        )
    } else {
        Column(Modifier.fillMaxSize().safeDrawingPadding()) {
            dev.lesfric.core.ui.SceneTitle(dev.lesfric.core.ui.Place.Village, "Connect", "Who you spend it with", Modifier.padding(start = 16.dp, end = 16.dp, top = 10.dp), height = 92.dp)
            Tabs(
                listOf("interactions", "people", "statistics", "template"), section, { section = it },
                Modifier.padding(start = 16.dp, top = 12.dp),
            )
            if (section == "people") LButton(
                "+  New person", { addingPerson = true },
                Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 10.dp), variant = Variant.Primary,
            )
            when (section) {
                "interactions" -> Interactions(repo, zone, today) { opened = it }
                "people" -> PeopleList(repo, today) { personId = it }
                "statistics" -> StatsView(repo) { personId = it }
                else -> TemplateView(repo)
            }
        }
    }
    opened?.let { OpenedSheet(repo, zone, it, entryEditor) { opened = null } }
    if (addingPerson) PersonSheet(repo, null, { addingPerson = false }, onSaved = { personId = it.id })
}

@Composable
private fun TemplateView(repo: ConnectRepository) {
    val template = load(repo, "template") { repo.template() }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 40.dp)) {
        template.error?.let {
            ErrorNote(it)
            LButton("Try again", template.retry)
        }
        template.data?.let {
            DocumentCard("Template for new people", "template", it, null, template.checked) { text -> repo.saveTemplate(text) }
        }
    }
}

@Composable
private fun Interactions(repo: ConnectRepository, zone: ZoneId, today: String, onOpen: (Opened) -> Unit) {
    var view by rememberSaveable { mutableStateOf("day") }
    var date by rememberSaveable { mutableStateOf(today) }
    var person by rememberSaveable { mutableStateOf("") }
    var medium by rememberSaveable { mutableStateOf("") }
    var days by rememberSaveable { mutableIntStateOf(30) }
    var filtering by rememberSaveable { mutableStateOf(false) }
    val now = rememberNow(30_000)

    val monday = mondayOf(date)
    val dates = when (view) {
        "week" -> (0L..6L).map { Dates.addDays(monday, it) }
        else -> listOf(date)
    }
    val from = if (view == "list") Dates.addDays(today, -(days - 1L)) else dates.first()
    val to = if (view == "list") today else dates.last()
    val feed = load(repo, from to to) { repo.interactions(from, to) }
    val people = load(repo, "people") { repo.people() }
    val namesOf: (List<String>) -> List<String> = { ids -> ids.mapNotNull { id -> people.data?.firstOrNull { it.id == id }?.name } }
    val shown = feed.data.orEmpty().filter {
        (person.isEmpty() || person in it.personIds) && (medium.isEmpty() || it.medium == medium)
    }
    val preset = if (person.isEmpty()) emptyList() else listOf(person)
    val active = listOf(person, medium).count { it.isNotEmpty() }

    Column(Modifier.padding(start = 16.dp, end = 16.dp, top = 10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Segmented(listOf("day", "week", "list"), view, { view = it })
        LButton("+  New interaction", { onOpen(Opened.Create(today, personIds = preset)) }, Modifier.fillMaxWidth(), variant = Variant.Primary)
        if (filtering) {
            val options = listOf("" to "Everyone") + people.data.orEmpty().map { it.id to it.name }
            if (options.any { it.first == person }) dev.lesfric.core.ui.SearchChoice("Person", options, person) { person = it }
            val ways = listOf("" to "Any way") + mediumOptions(repo)
            if (ways.any { it.first == medium }) Choice("How", ways, medium) { medium = it }
        }
    }
    val filterButton: @Composable () -> Unit = {
        LButton(
            if (filtering) "Hide" else if (active > 0) "Filter · $active" else "Filter",
            { filtering = !filtering }, variant = Variant.Ghost,
        )
    }
    feed.error?.let {
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            ErrorNote(it)
            LButton("Try again", feed.retry)
        }
    }
    if (view == "list") {
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 20.dp, end = 20.dp, top = 6.dp, bottom = 40.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            filterButton()
            if (feed.data != null && shown.isEmpty()) {
                Text("No interactions in the last $days days.", style = Type.bodySmall, modifier = Modifier.padding(vertical = 24.dp))
            }
            Rows(repo, shown, zone, today, now, namesOf) { onOpen(Opened.Edit(it)) }
            if (feed.data != null && days < 360) LButton("Show older", { days = (days + 60).coerceAtMost(360) }, Modifier.fillMaxWidth())
        }
    } else {
        val step = if (view == "week") 7L else 1L
        val last = if (view == "week") mondayOf(today) else today
        val first = if (view == "week") monday else date
        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowLeft, "Previous $view", { date = Dates.addDays(date, -step) })
            Column(Modifier.weight(1f).clickable { date = today }, horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    if (view == "week") "${Dates.short(monday, today)} – ${Dates.short(dates.last(), today)}" else if (date == today) "Today" else Dates.short(date, today),
                    style = Type.heading,
                )
                Text(if (shown.isEmpty()) "No interactions" else "${shown.size} ${if (shown.size == 1) "interaction" else "interactions"}", style = Type.label)
            }
            filterButton()
            IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowRight, "Next $view", { if (first < last) date = minOf(Dates.addDays(date, step), today) })
        }
        Calendar(
            dates, today, zone, shown, namesOf, now,
            onOpen = { onOpen(Opened.Edit(it)) },
            onCreate = { start -> onOpen(Opened.Create(date, start = start, personIds = preset)) },
            onCreateAllDay = { onOpen(Opened.Create(it, allDay = true, personIds = preset)) },
            onPickDay = {
                date = it
                view = "day"
            },
        )
    }
}

/** One day's interactions, for the Reflect day page. */
@Composable
private fun DayRows(repo: ConnectRepository, zone: ZoneId, today: String, date: String, entryEditor: EntryEditor) {
    val feed = load(repo, "day-$date") { repo.interactions(date, date) }
    val people = load(repo, "people") { repo.people() }
    val namesOf: (List<String>) -> List<String> = { ids -> ids.mapNotNull { id -> people.data?.firstOrNull { it.id == id }?.name } }
    var opened by remember { mutableStateOf<Opened?>(null) }
    ErrorNote(feed.error)
    if (feed.data?.isEmpty() == true) Text("No interactions recorded.", style = Type.bodySmall)
    Rows(repo, feed.data.orEmpty(), zone, today, rememberNow(30_000), namesOf, dated = false) { opened = Opened.Edit(it) }
    opened?.let { OpenedSheet(repo, zone, it, entryEditor) { opened = null } }
}

/** Every interaction with one person, newest first. */
@Composable
private fun History(repo: ConnectRepository, zone: ZoneId, today: String, personId: String, onOpen: (Opened) -> Unit) {
    val feed = load(repo, "with-$personId") { repo.interactionsWith(personId) }
    val people = load(repo, "people") { repo.people() }
    val namesOf: (List<String>) -> List<String> = { ids -> ids.mapNotNull { id -> people.data?.firstOrNull { it.id == id }?.name } }
    var view by rememberSaveable(personId) { mutableStateOf("list") }
    var date by rememberSaveable(personId) { mutableStateOf(today) }
    val now = rememberNow(30_000)
    Segmented(listOf("list", "calendar"), view, { view = it })
    ErrorNote(feed.error)
    if (view == "list") {
        if (feed.data?.isEmpty() == true) Text("No interactions yet.", style = Type.bodySmall)
        Rows(repo, feed.data.orEmpty(), zone, today, now, namesOf, onOpen = { onOpen(Opened.Edit(it)) })
        return
    }
    val monday = mondayOf(date)
    val dates = (0..6L).map { Dates.addDays(monday, it) }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text("${Dates.short(monday, today)} – ${Dates.short(dates.last(), today)}", style = Type.body, modifier = Modifier.weight(1f))
        IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowLeft, "Previous week", { date = Dates.addDays(date, -7) })
        IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowRight, "Next week", { if (dates.last() < today) date = minOf(Dates.addDays(date, 7), today) })
    }
    Calendar(
        dates, today, zone, feed.data.orEmpty(), namesOf, now,
        onOpen = { onOpen(Opened.Edit(it)) },
        onCreate = { start -> onOpen(Opened.Create(date, start = start, personIds = listOf(personId))) },
        onCreateAllDay = { onOpen(Opened.Create(it, allDay = true, personIds = listOf(personId))) },
        // Tapping a day's name moves to it, and the week stays.
        onPickDay = { date = it },
    )
}

@Composable
private fun Rows(repo: ConnectRepository, items: List<Interaction>, zone: ZoneId, today: String, now: Long, namesOf: (List<String>) -> List<String>, dated: Boolean = true, onOpen: (Interaction) -> Unit) {
    val options = mediumOptions(repo)
    items.groupBy { it.day(zone) }.forEach { (day, group) ->
        if (dated) Label(if (day == today) "Today" else Dates.short(day, today), Modifier.padding(top = 8.dp), color = Tokens.text)
        group.forEach { item -> key(item.kind, item.id) {
            Row(
                Modifier.fillMaxWidth().unsaved(item.id)
                    .then(if (dated) Modifier.card() else Modifier.background(Tokens.raised, RoundedCornerShape(14.dp)))
                    .clickable { onOpen(item) }.padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                val names = namesOf(item.personIds)
                Box { Avatar(names.firstOrNull() ?: "?") }
                Column(Modifier.weight(1f)) {
                    Text(nameList(names), style = Type.body.copy(fontWeight = Type.heading.fontWeight), maxLines = 1, overflow = TextOverflow.Ellipsis)
                    val start = item.start?.let(Instant::parse)
                    val end = item.end?.let(Instant::parse)
                    val time = if (start == null) "Here and there" else "${clock(minutesOf(start, zone))} – ${end?.let { clock(minutesOf(it, zone)) } ?: "now"}"
                    Text(listOfNotNull(time, mediumLabel(item.medium, options), initiatedLabel(item.initiatedBy, namesOf), item.timeEntry?.label).joinToString(" · "), style = Type.label, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    item.summary?.let { Text(it, style = Type.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis) }
                }
                if (item.start != null) {
                    val length = (item.end?.let { Instant.parse(it).toEpochMilli() } ?: now) - Instant.parse(item.start).toEpochMilli()
                    Text(duration(length), style = Type.mono.copy(color = Tokens.text))
                }
            }
            if (!isNew(item.id)) LocalCaptureSlots.current?.Linked(null, item.id, item.personIds)
        } }
    }
}

/** How many of the latest interactions are offered, besides those already chosen. */
private const val OFFERED = 12

/** Which interactions a thought or feeling is about. Hidden until there is one to pick. */
@Composable
private fun InteractionChips(repo: ConnectRepository, zone: ZoneId, personIds: List<String>, value: List<String>, onChange: (List<String>, List<String>) -> Unit) {
    val today = Dates.today(zone.id)
    val from = Dates.addDays(today, -365)
    val feed = load(repo, from to today) { repo.interactions(from, today) }
    val people = load(repo, "people") { repo.people() }
    val all = feed.data.orEmpty().filterNot { isNew(it.id) }
    val latest = all.filter { i -> personIds.isEmpty() || i.personIds.any { it in personIds } }.take(OFFERED).map { it.id }.toSet()
    val shown = all.filter { it.id in latest || it.id in value }
    if (shown.isEmpty()) return
    Label("About an interaction (optional)")
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        shown.forEach { item ->
            val day = item.day(zone)
            val names = item.personIds.mapNotNull { id -> people.data?.firstOrNull { it.id == id }?.name }
            val text = listOfNotNull(if (day == today) "Today" else Dates.short(day, today), nameList(names), item.topic ?: item.timeEntry?.label).joinToString(" · ")
            val on = item.id in value
            Chip(text, on, {
                if (on) onChange(value - item.id, emptyList()) else onChange(value + item.id, item.personIds)
            })
        }
    }
}
