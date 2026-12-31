package dev.lesfric.feature.reflect.day

import androidx.compose.ui.text.input.KeyboardType
import dev.lesfric.core.network.isNew
import dev.lesfric.core.ui.unsaved
import dev.lesfric.core.network.keepShowing
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DateRange
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.ui.LocalPhotoSlots
import dev.lesfric.core.ui.Markdown
import dev.lesfric.core.ui.CaptureRequest
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Landscape
import dev.lesfric.core.ui.LocalCaptureSlots
import dev.lesfric.core.ui.LocalPeopleSlots
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Place
import dev.lesfric.core.ui.SearchChoice
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import dev.lesfric.core.ui.ink
import dev.lesfric.core.ui.matches
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

internal class Loaded<T>(val data: T?, val error: String?)

/**
 * Shows what [fetch] came to last time, then what it comes to now, and again after every write.
 * [fresh] is for a form that must not start from an old copy: it waits for the server.
 */
@Composable
internal fun <T> load(repo: DayRepository, key: Any?, fresh: Boolean = false, fetch: suspend () -> T): Loaded<T> {
    val revision by repo.revision.collectAsState()
    var data by remember(key) { mutableStateOf<T?>(null) }
    var error by remember(key) { mutableStateOf<String?>(null) }
    LaunchedEffect(key, revision) {
        keepShowing(fetch, { data = it }, { error = it }, fresh)
    }
    return Loaded(data, error)
}

private fun colorOf(hex: String): Color =
    runCatching { Color(android.graphics.Color.parseColor(hex)) }.getOrDefault(Color(0xFF8B929C))

private fun skyAt(hour: Int) = when (hour) {
    in 5..10 -> Place.Sunrise
    in 11..16 -> Place.Day
    in 17..19 -> Place.Dusk
    else -> Place.Night
}

private val clockFormat = DateTimeFormatter.ofPattern("HH:mm")
private fun clock(iso: String, zone: ZoneId): String = Instant.parse(iso).atZone(zone).format(clockFormat)
private fun clockOf(minutes: Int) = "%02d:%02d".format(minutes / 60, minutes % 60)

@Composable
internal fun DayScreen(
    repo: DayRepository,
    timezone: String,
    initial: String,
    onDate: (String) -> Unit,
    onWeek: (String) -> Unit,
    onInsights: () -> Unit,
    onPlan: () -> Unit,
    profile: @Composable () -> Unit,
    calendar: @Composable (date: String, today: String, version: Any?) -> Unit,
    taskDetails: @Composable (taskId: String, today: String) -> Unit,
    notice: @Composable () -> Unit,
) {
    val zone = remember(timezone) { ZoneId.of(timezone) }
    val today = Dates.today(timezone)
    var saved by rememberSaveable { mutableStateOf("") }
    val date = saved.ifEmpty { initial }
    fun go(to: String) {
        saved = if (to == today) "" else to
        onDate(to)
    }
    var picking by remember { mutableStateOf(false) }
    var request by remember { mutableStateOf<CaptureRequest?>(null) }
    val slots = LocalCaptureSlots.current
    // Capture's forms write through Capture; this makes the page notice.
    val captured = slots?.revision() ?: 0
    LaunchedEffect(captured) { if (captured > 0) repo.invalidate() }

    val loaded = load(repo, date) { repo.day(date) }
    val data = loaded.data?.takeIf { it.date == date }
    val future = date > today
    // Asked for now, not when their cards appear, so that they go with the rest of the day.
    val worry = if (date == today) load(repo, "worries") { repo.worries() }.data?.firstOrNull() else null
    val earlier = if (future) emptyList() else load(repo, "on-this-day-$date") { repo.onThisDay(date) }.data.orEmpty()
    val place = when {
        date == today -> skyAt(LocalTime.now(zone).hour)
        future -> Place.Sunrise
        else -> Place.Dusk
    }
    val day = LocalDate.parse(date)

    fun tickThought(id: String, done: Boolean) = repo.setThoughtDoneSoon(id, done)
    fun add(kind: String, moment: String = "day") {
        request = CaptureRequest(kind, date = date, moment = moment)
    }
    fun open(kind: String, id: String? = null) {
        request = CaptureRequest(kind, id, date)
    }

    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState())
            .padding(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 40.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (date == today) notice()
        Landscape(place, 210.dp, Modifier.fillMaxWidth()) {
            Row(
                Modifier.align(Alignment.TopEnd).padding(12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                profile()
                dev.lesfric.core.ui.SideMenuButton()
            }
            Column(Modifier.align(Alignment.TopStart).padding(22.dp)) {
                val full = day.format(DateTimeFormatter.ofPattern("MMMM d, yyyy", Locale.US))
                Text(if (date == today) "Today, $full" else full, style = Type.caption.copy(color = place.ink.copy(alpha = 0.8f)))
                Text(day.format(DateTimeFormatter.ofPattern("EEEE", Locale.US)), style = Type.title.copy(color = place.ink, fontSize = 44.sp, lineHeight = 48.sp))
                if (!future) DayMarkLine(repo, date, place.ink)
            }
            Row(
                Modifier.align(Alignment.BottomStart).padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowLeft, "Previous day", { go(Dates.addDays(date, -1)) })
                IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowRight, "Next day", { go(Dates.addDays(date, 1)) })
                IconTap(Icons.Rounded.DateRange, "Pick a day", { picking = true })
                if (date != today) LButton("Today", { go(today) })
            }
        }
        if (date == today) WeekBanner(repo, today, onPlan, onReview = onWeek)
        ErrorNote(loaded.error)
        if (future) Text("This day hasn’t happened yet. You can plan it and pick its tasks.", style = Type.bodySmall, modifier = Modifier.padding(horizontal = 6.dp))
        if (data == null) {
            if (loaded.error == null) Text("Loading…", style = Type.bodySmall, modifier = Modifier.padding(16.dp))
            return@Column
        }

        Chapter(Place.Sunrise, "Start of day", "What you’re walking into")
        DayCard("Plan", if (data.plan == null) "+  Plan" else "Edit", { open("plan") }) {
            val plan = data.plan
            if (plan == null) Empty("No plan written.")
            else Text(plan.text, style = Type.body, modifier = Modifier.fillMaxWidth().clickable { open("plan") })
        }
        DayTasks(repo, data, today, taskDetails)
        calendar(date, today, data.calendar)
        if (!future) {
            Moment(data, zone, "start", ::add, ::open, ::tickThought)
            if (worry != null) DidItComeTrue(repo, timezone, worry)
            OnThisDay(earlier)

            Chapter(Place.Day, "During the day", "Who and what filled it")
            DayCard("Interactions", null, {}) {
                LocalPeopleSlots.current?.DayInteractions(date)
                LocalPeopleSlots.current?.TrackerAction(date) {}
            }
            DayCard("Journal", "+  Page", { open("journal") }) {
                if (data.journals.isEmpty()) Empty("Nothing written.")
                data.journals.forEach { j ->
                    Page(data.categories[j.categoryId] ?: "Journal", j.body) { open("journal", j.categoryId) }
                }
            }
            Moment(data, zone, "day", ::add, ::open, ::tickThought)
            DayCard("Events", "+  Event", { add("event") }) {
                if (data.events.isEmpty()) Empty("Nothing noted.")
                data.events.sortedBy { Instant.parse(it.at) }.forEach { e ->
                    Line(e.description, "", id = e.id) { open("event", e.id) }
                }
            }
            LocalPhotoSlots.current?.Photos("day", date)

            Chapter(Place.Night, "End of day", "What you’re left with")
            PlannedActualCard(data)
            Moment(data, zone, "end", ::add, ::open, ::tickThought)
            DayCard("Progress", "+  Progress", { add("progress") }) {
                if (data.progress.isEmpty()) Empty("Nothing noted.")
                data.progress.forEach { p -> Line(p.text, "", id = p.id) { open("progress", p.id) } }
            }
            DayCard("Completed", null, {}) {
                if (data.completed.isEmpty()) Empty("No tasks completed.")
                data.completed.forEach {
                    key(it.id) {
                        Line(it.name, "")
                        taskDetails(it.id, today)
                    }
                }
            }
            TimeCard(data)
        }
        Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            LButton("Your week", { onWeek(date) }, Modifier.weight(1f))
            LButton("Insights", onInsights, Modifier.weight(1f), variant = Variant.Primary)
        }
    }
    request?.let { current -> slots?.Form(current) { request = null } }
    if (picking) MonthPicker(repo, zone, date, today, { picking = false }) {
        picking = false
        go(it)
    }
}

@Composable
private fun Chapter(place: Place, title: String, about: String) {
    Landscape(place, 92.dp, Modifier.fillMaxWidth().padding(top = 14.dp)) {
        Column(Modifier.align(Alignment.CenterStart).padding(horizontal = 20.dp)) {
            Text(title, style = Type.title.copy(color = place.ink, fontSize = 26.sp, lineHeight = 31.sp))
            Text(about, style = Type.caption.copy(color = place.ink.copy(alpha = 0.8f)))
        }
    }
}

@Composable
private fun DayCard(title: String, action: String?, onAction: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(Modifier.fillMaxWidth().heightIn(min = 36.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(title, style = Type.heading, modifier = Modifier.weight(1f))
            if (action != null) LButton(action, onAction)
        }
        content()
    }
}

@Composable
private fun Empty(text: String) = Text(text, style = Type.bodySmall)

/** A journal page, in full. */
@Composable
private fun Page(title: String, body: String, onClick: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().background(Tokens.raised, androidx.compose.foundation.shape.RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 11.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(title, style = Type.body.copy(fontWeight = Type.strong))
        Markdown(body)
    }
}

@Composable
private fun Line(title: String, text: String, dot: Color? = null, id: String = "", onClick: (() -> Unit)? = null) {
    Column(
        Modifier.fillMaxWidth().unsaved(id).background(Tokens.raised, androidx.compose.foundation.shape.RoundedCornerShape(14.dp))
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(horizontal = 14.dp, vertical = 11.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (dot != null) Box(Modifier.size(11.dp).background(dot, CircleShape))
            Text(title, style = Type.body)
        }
        if (text.isNotBlank()) Text(text, style = Type.bodySmall, maxLines = 6, overflow = TextOverflow.Ellipsis)
    }
}

/** The feelings and thoughts of one part of the day. */
@Composable
private fun Moment(data: DayRecords, zone: ZoneId, moment: String, add: (String, String) -> Unit, open: (String, String?) -> Unit, tick: (String, Boolean) -> Unit) {
    DayCard("Feelings and thoughts", null, {}) {
        val feelings = data.feelings.filter { it.moment == moment }.sortedBy { Instant.parse(it.at) }
        val thoughts = data.thoughts.filter { it.moment == moment }.sortedBy { Instant.parse(it.at) }
        if (feelings.isEmpty() && thoughts.isEmpty()) Empty("Nothing logged.")
        feelings.forEach { f ->
            val type = data.types[f.feelingTypeId]
            val text = listOfNotNull(f.note, f.outcome?.let { "How it turned out: $it" }).joinToString("\n")
            Line("${type?.name ?: "Feeling"}  ·  ${clock(f.at, zone)}", text, type?.let { colorOf(it.color) }, f.id) { open("feeling", f.id) }
        }
        thoughts.forEach { t ->
            Line(t.text, clock(t.at, zone), id = t.id) { open("thought", t.id) }
            if (t.actionable && !isNew(t.id)) {
                val done = t.doneAt != null
                LButton(if (done) "✓  Done" else "Mark done", { tick(t.id, !done) })
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            LButton("+  Feeling", { add("feeling", moment) })
            LButton("+  Thought", { add("thought", moment) })
        }
    }
}

@Composable
private fun DayTasks(repo: DayRepository, data: DayRecords, today: String, details: @Composable (taskId: String, today: String) -> Unit) {
    val date = data.date
    val scope = rememberCoroutineScope()
    fun info(t: Task) = TaskInfo(t.id, t.name, t.kind, t.status, t.goalName)
    /** The task with [id], wherever on this page it was offered from. */
    fun infoOf(id: String) = data.open.firstOrNull { it.id == id }?.let(::info)
        ?: data.calendar.recurring.firstOrNull { it.task.id == id }?.task
        ?: data.leftover.firstOrNull { it.task.id == id }?.task
    var error by remember { mutableStateOf<String?>(null) }
    var adding by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    // Empty means none.
    var category by remember { mutableStateOf("") }
    var categories by remember { mutableStateOf(emptyList<Named>()) }
    var query by rememberSaveable { mutableStateOf("") }
    var browsing by rememberSaveable { mutableStateOf(false) }
    fun run(block: suspend () -> Unit) {
        scope.launch {
            try {
                error = null
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.displayMessage()
            }
        }
    }
    val picked = data.calendar.scheduled.filter { it.date == date }
    val taken = picked.map { it.task.id }.toSet()
    val suggestions = linkedMapOf<String, Pair<String, String>>()
    if (date >= today) {
        val open = data.open.associateBy { it.id }
        data.leftover.filter { it.task.id !in taken && it.task.id in open }
            .forEach { suggestions[it.task.id] = it.task.name to "from yesterday" }
        data.open.filter { it.kind == "one_off" && it.id !in taken }.forEach { t ->
            val deadline = t.effectiveDeadline
            if (deadline != null && deadline <= date) suggestions[t.id] = t.name to Dates.dueIn(deadline, date)
        }
        data.calendar.recurring.filter { it.date == date && !it.done && it.task.id !in taken }
            .forEach { suggestions[it.task.id] = it.task.name to "repeats" }
    }
    DayCard("Tasks I want to do", "+  Task", { adding = true }) {
        ErrorNote(error)
        if (picked.isEmpty()) Empty("Nothing picked yet.")
        picked.forEach { item ->
            val enabled = item.task.status != "cancelled" && !(item.task.kind == "recurring" && date > today)
            Row(Modifier.unsaved(item.id), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(
                    Modifier.size(34.dp).background(if (item.done) Tokens.signal else Tokens.raised, CircleShape)
                        .border(2.dp, if (item.done) Tokens.signal else Tokens.lineStrong, CircleShape)
                        .clickable(enabled = enabled) { repo.tickSoon(item, date, today) }
                        .semantics { contentDescription = "${if (item.done) "Mark not done" else "Mark done"}: ${item.task.name}" },
                    contentAlignment = Alignment.Center,
                ) {
                    if (item.done) Icon(Icons.Rounded.Check, null, Modifier.size(19.dp), tint = Tokens.onSignal)
                }
                Column(Modifier.weight(1f)) {
                    Text(item.task.name, style = Type.body.copy(textDecoration = if (item.done) TextDecoration.LineThrough else null))
                    if (item.start != null && item.end != null) Text("${clockOf(item.start)} – ${clockOf(item.end)}", style = Type.label)
                }
                IconTap(Icons.Rounded.Close, "Take ${item.task.name} off this day", { repo.unscheduleSoon(item) }, filled = false)
            }
            if (item.task.id.isNotEmpty()) details(item.task.id, today)
        }
        @Composable
        fun choice(id: String, title: String, why: String?) {
            Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(title, style = Type.body)
                        if (why != null) Text(why, style = Type.label)
                    }
                    LButton("Pick", { infoOf(id)?.let { repo.scheduleSoon(it, date) } }, Modifier.semantics { contentDescription = "Pick $title" })
                }
                details(id, today)
            }
        }
        val searching = query.isNotBlank() || browsing
        if (suggestions.isNotEmpty() && !searching) {
            Label("Left over, due or repeating")
            suggestions.forEach { (id, task) -> key(id) { choice(id, task.first, task.second) } }
        }
        if (date >= today) {
            LTextField("Search all open tasks", query, { query = it })
            LButton(if (searching) "Hide" else "Show all", {
                browsing = !searching
                query = ""
            }, variant = Variant.Ghost)
            if (searching) {
                val found = data.open.filter { it.id !in taken && matches(query.trim(), it.name, it.description, it.goalName) }
                if (found.isEmpty()) Empty(if (query.isBlank()) "No open tasks left." else "No open task matches.")
                found.forEach { key(it.id) { choice(it.id, it.name, null) } }
            }
        }
    }
    if (adding) Sheet("Add a task to this day", { adding = false }) {
        val choices = data.open.filter { it.id !in taken }
        // Without them the task can still be added, just with no category.
        LaunchedEffect(Unit) {
            try {
                categories = repo.choices().second.filter { !it.archived }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.displayMessage()
            }
        }
        LTextField("New task", name, { name = it })
        if (categories.isNotEmpty()) {
            SearchChoice("Category", listOf("" to "No category") + categories.map { it.id to it.name }, category) { category = it }
        }
        SheetActions("Add", {
            val text = name.trim()
            adding = false
            val chosen = category.ifEmpty { null }
            name = ""
            category = ""
            repo.addTaskSoon(text, date, chosen)
        }, { adding = false }, enabled = name.isNotBlank())
        if (choices.isNotEmpty()) Label("Or one you already have")
        choices.forEach { t ->
            Line(t.name, t.goalName) {
                adding = false
                repo.scheduleSoon(info(t), date)
            }
        }
    }
}

@Composable
private fun TimeCard(data: DayRecords) {
    fun minutes(e: Entry) = ((e.end?.let { Instant.parse(it).toEpochMilli() } ?: System.currentTimeMillis()) - Instant.parse(e.start).toEpochMilli()).coerceAtLeast(0) / 60_000
    val total = data.entries.sumOf(::minutes).toInt()
    DayCard("Where the day went", null, {}) {
        if (data.entries.isEmpty()) {
            Empty("No time tracked.")
            return@DayCard
        }
        Text(hoursText(total), style = Type.title)
        val measured = data.entries.flatMap { it.shares() }.filter { it.focus != null && it.categoryId !in data.outOfFocus }
        val measuredMinutes = measured.sumOf { minutes(it) * it.weight }
        if (measuredMinutes > 0) {
            val lost = measured.sumOf { minutes(it) * it.weight * (100 - (it.focus ?: 100)) } / 100
            val percent = ((measuredMinutes - lost) * 100 / measuredMinutes).toInt()
            Text("$percent% focus · ${hoursText(lost.toInt())} distracted", style = Type.bodySmall)
        }
        val parts = data.entries.flatMap { it.shares() }
        fun group(title: String, label: (Entry) -> String?): Pair<String, List<Pair<String, Int>>> =
            title to parts.mapNotNull { e -> label(e)?.let { it to (minutes(e) * e.weight).toInt() } }
                .groupBy({ it.first }, { it.second }).map { (k, v) -> k to v.sum() }.sortedByDescending { it.second }
        listOf(
            group("Goals") { it.task?.goalName?.ifEmpty { null } },
            group("Tasks") { it.task?.name },
            group("Categories") { e -> e.categoryId?.let(data.categories::get) },
        ).forEach { (title, rows) ->
            if (rows.isNotEmpty()) {
                Label(title)
                rows.take(6).forEach { (name, mins) ->
                    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Row {
                            Text(name, style = Type.bodySmall.copy(color = Tokens.text), modifier = Modifier.weight(1f))
                            Text(hoursText(mins), style = Type.mono)
                        }
                        Box(Modifier.fillMaxWidth().height(6.dp).background(Tokens.raised, Pill)) {
                            if (total > 0 && mins > 0) Box(Modifier.fillMaxWidth((mins.toFloat() / total).coerceAtMost(1f)).height(6.dp).background(Tokens.signal, Pill))
                        }
                    }
                }
            }
        }
    }
}

/** Brings back one old worry that nobody has written an ending for. */
@Composable
private fun DidItComeTrue(repo: DayRepository, timezone: String, feeling: Worry) {
    val zone = remember(timezone) { ZoneId.of(timezone) }
    val today = Dates.today(timezone)
    var text by remember(feeling.id) { mutableStateOf("") }
    DayCard("Did it come true?", null, {}) {
        Text("${feeling.name}  ·  ${Dates.short(localDate(feeling.at, zone), today)}", style = Type.label)
        Text(feeling.note, style = Type.body)
        LTextField("How did it turn out?", text, { text = it }, singleLine = false, minLines = 2)
        LButton("Save", {
            repo.setOutcomeSoon(feeling, text.trim())
        }, variant = Variant.Primary, enabled = text.isNotBlank())
    }
}

private val spans = mapOf(1 to "A month ago", 3 to "Three months ago", 6 to "Six months ago", 12 to "A year ago", 24 to "Two years ago")

/** What was recorded on this date in earlier months and years. Hidden if there is nothing. */
@Composable
private fun OnThisDay(found: List<Earlier>) {
    if (found.isEmpty()) return
    DayCard("On this day", null, {}) { found.forEach { Line(spans[it.months].orEmpty(), it.lines.joinToString("\n")) } }
}

/** A month of days, each with a dot for how it felt and a bar for how much was tracked. */
@Composable
private fun MonthPicker(repo: DayRepository, zone: ZoneId, date: String, today: String, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    var offset by remember { mutableIntStateOf(0) }
    val month = YearMonth.from(LocalDate.parse(date)).plusMonths(offset.toLong())
    val data = load(repo, month) { repo.monthMood(month.atDay(1).toString(), month.atEndOfMonth().toString()) }.data
    val tones = data?.third.orEmpty().associate { it.id to it.tone }
    val mood = data?.second.orEmpty().filter { it.feelingTypeId in tones }.groupBy { localDate(it.at, zone) }
        .mapValues { (_, list) -> list.map { tones.getValue(it.feelingTypeId) }.average() }
    val tracked = data?.first.orEmpty().filter { it.end != null }.groupBy { localDate(it.start, zone) }
        .mapValues { (_, list) -> list.sumOf { Instant.parse(it.end).toEpochMilli() - Instant.parse(it.start).toEpochMilli() } / 3_600_000.0 }
    Sheet(month.format(DateTimeFormatter.ofPattern("MMMM yyyy", Locale.US)), onDismiss) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowLeft, "Previous month", { offset-- })
            IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowRight, "Next month", { offset++ })
        }
        val cells: List<Int?> = List(month.atDay(1).dayOfWeek.value - 1) { null } + (1..month.lengthOfMonth()).toList()
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                listOf("M", "T", "W", "T", "F", "S", "S").forEach {
                    Box(Modifier.weight(1f), contentAlignment = Alignment.Center) { Text(it, style = Type.label) }
                }
            }
            cells.chunked(7).forEach { week ->
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    (week + List(7 - week.size) { null }).forEach { n ->
                        if (n == null) Spacer(Modifier.weight(1f))
                        else {
                            val day = month.atDay(n).toString()
                            val on = day == date
                            val ink = if (on) Tokens.onSignal else if (day > today) Tokens.text3 else Tokens.text
                            Column(
                                Modifier.weight(1f).height(54.dp)
                                    .background(if (on) Tokens.signal else Tokens.raised, androidx.compose.foundation.shape.RoundedCornerShape(12.dp))
                                    .border(1.dp, if (day == today && !on) Tokens.lineStrong else Color.Transparent, androidx.compose.foundation.shape.RoundedCornerShape(12.dp))
                                    .clickable { onPick(day) }
                                    .semantics { contentDescription = day },
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.Center,
                            ) {
                                Text("$n", style = Type.bodySmall.copy(color = ink))
                                val tone = mood[day]
                                Box(
                                    Modifier.padding(top = 3.dp).size(6.dp).background(
                                        when {
                                            tone == null -> Color.Transparent
                                            tone > 0.66 -> Tokens.good
                                            tone < -0.66 -> Tokens.bad
                                            else -> Tokens.text3
                                        }, CircleShape,
                                    ),
                                )
                                val hours = tracked[day] ?: 0.0
                                Box(Modifier.padding(top = 3.dp).height(3.dp).width((26 * (hours / 10).coerceAtMost(1.0)).dp).background(ink.copy(alpha = 0.5f), Pill))
                            }
                        }
                    }
                }
            }
        }
        Text("Dot: how the day felt. Line: time tracked.", style = Type.label)
    }
}

/** What the day is called and how it went, under its name. */
@Composable
private fun DayMarkLine(repo: DayRepository, date: String, ink: Color) {
    val marks = load(repo, "mark-$date") { listOfNotNull(repo.dayMark(date)) }
    val known = marks.data ?: return
    val mark = known.firstOrNull()
    var open by remember(date) { mutableStateOf(false) }
    val score = mark?.rating?.let { "${number(it)}/10" + if (mark.oldScale) " (old scale)" else "" }
    Text(
        (listOfNotNull(mark?.title, score).joinToString("  ·  ").ifEmpty { "Name and rate the day" }) + "  ✎",
        style = Type.bodySmall.copy(color = ink.copy(alpha = 0.85f)), maxLines = 2,
        modifier = Modifier.unsaved("mark-$date", ink).clickable { open = true }.padding(vertical = 6.dp),
    )
    if (!open) return
    var title by remember { mutableStateOf(mark?.title.orEmpty()) }
    var rating by remember { mutableStateOf(mark?.rating?.let(::number).orEmpty()) }
    val value = rating.trim().toDoubleOrNull()?.takeIf { it in 0.0..10.0 }
    Sheet("The day", { open = false }) {
        LTextField("Title", title, { title = it.take(300) })
        LTextField("Rating out of 10", rating, { rating = it.take(5) }, keyboardType = KeyboardType.Decimal)
        SheetActions("Save", {
            repo.setDayMarkSoon(date, title.trim().ifEmpty { null }, value)
            open = false
        }, { open = false }, enabled = rating.isBlank() || value != null)
    }
}
