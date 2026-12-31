package dev.lesfric.feature.reflect.chronicle.ui

import dev.lesfric.core.ui.unsaved
import dev.lesfric.feature.reflect.chronicle.data.EntryTask
import dev.lesfric.feature.reflect.chronicle.domain.isStale
import androidx.activity.compose.BackHandler
import androidx.compose.ui.unit.sp
import dev.lesfric.feature.reflect.chronicle.domain.DateRange
import dev.lesfric.feature.reflect.chronicle.domain.focusOf
import dev.lesfric.feature.reflect.chronicle.domain.drawnEnd
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.Pick
import dev.lesfric.core.ui.Segmented
import dev.lesfric.core.ui.StepRow
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.LocalPeopleSlots
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import dev.lesfric.feature.reflect.chronicle.data.Category
import dev.lesfric.feature.reflect.chronicle.data.ChronicleRepository
import dev.lesfric.feature.reflect.chronicle.data.Entry
import dev.lesfric.feature.reflect.chronicle.data.ResolveResult
import dev.lesfric.feature.reflect.chronicle.domain.clock
import dev.lesfric.feature.reflect.chronicle.domain.dateOf
import dev.lesfric.feature.reflect.chronicle.domain.dayStart
import dev.lesfric.feature.reflect.chronicle.domain.duration
import dev.lesfric.feature.reflect.chronicle.domain.endMs
import dev.lesfric.feature.reflect.chronicle.domain.gapAt
import dev.lesfric.feature.reflect.chronicle.domain.label
import dev.lesfric.feature.reflect.chronicle.domain.minutesOf
import dev.lesfric.feature.reflect.chronicle.domain.placeDay
import dev.lesfric.feature.reflect.chronicle.domain.startMs
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.add
import dev.lesfric.feature.reflect.chronicle.domain.goalNames
import dev.lesfric.feature.reflect.chronicle.domain.inFocus
import dev.lesfric.feature.reflect.chronicle.domain.ownCategory
import androidx.compose.material.icons.rounded.PlayArrow
import java.time.Instant
import java.time.ZoneId

private fun EntryTask.isOpen() = status != "completed" && status != "cancelled"

/** The same thing again: same task if it is still open, otherwise same name and category. */
private fun continuing(entry: Entry) = buildJsonObject {
    val open = entry.tasks.filter { it.isOpen() }
    if (open.isNotEmpty()) {
        put("title", JsonPrimitive(entry.title))
        putJsonArray("taskIds") { open.forEach { add(it.id) } }
        put("categoryId", JsonPrimitive(entry.ownCategory()))
    } else {
        put("title", entry.label())
        put("categoryId", JsonPrimitive(if (entry.tasks.isEmpty()) entry.categoryId else null))
    }
}

private class Toast(val text: String, val undoId: String?)

private fun ResolveResult.describe(): String {
    val parts = listOfNotNull(
        "$trimmed trimmed".takeIf { trimmed > 0 },
        "$split split".takeIf { split > 0 },
        "$deleted removed".takeIf { deleted > 0 },
    )
    return if (parts.isEmpty()) "Nothing overlaps it any more" else "Overlap fixed: ${parts.joinToString(", ")}"
}

@Composable
fun ChronicleScreen(
    repo: ChronicleRepository,
    timezone: String,
    /** Automatic tracking. It is a feature of its own, and the app puts it here. */
    collect: @Composable () -> Unit,
) {
    val zone = remember(timezone) { ZoneId.of(timezone) }
    val now = rememberNow(30_000)
    val today = dateOf(Instant.ofEpochMilli(now), zone)
    var section by rememberSaveable { mutableStateOf("tracker") }
    var view by rememberSaveable { mutableStateOf("day") }
    var date by rememberSaveable { mutableStateOf(today) }
    var sheet by remember { mutableStateOf<EntryMode?>(null) }
    var toast by remember { mutableStateOf<Toast?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val scroll = rememberScrollState()
    val weekScroll = rememberScrollState()
    val categories = load(repo, "categories") { repo.categories() }.data.orEmpty()

    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().safeDrawingPadding()) {
            dev.lesfric.core.ui.SceneTitle(dev.lesfric.core.ui.Place.Sea, "Chronicle", "Where your time goes", Modifier.padding(start = 16.dp, end = 16.dp, top = 10.dp), height = 92.dp)
            Segmented(
                listOf("tracker", "collect", "statistics", "categories"), section, { section = it },
                Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 6.dp),
            )
            val viewPick: @Composable RowScope.() -> Unit = {
                Pick("View", listOf("day", "week", "list"), view, { view = it }, Modifier.padding(start = 6.dp))
            }
            error?.let { ErrorNote(it, Modifier.padding(horizontal = 20.dp, vertical = 6.dp)) }
            if (section == "collect") {
                collect()
            } else if (section == "statistics") {
                StatsView(repo, zone, today, now)
            } else if (section == "categories") {
                CategoriesView(repo, zone, today, now)
            } else if (view == "week") {
                WeekView(
                    repo, zone, date, today, now, categories, weekScroll,
                    onDate = { date = it },
                    onPickDay = {
                        date = it
                        view = "day"
                    },
                    onCreate = { start, end -> sheet = EntryMode.Create(start, end) },
                    onOpen = { sheet = EntryMode.Edit(it) },
                    end = viewPick,
                )
            } else if (view == "day") {
                DayView(
                    repo, zone, date, today, now, categories, scroll,
                    onDate = { date = it },
                    onCreate = { start, end -> sheet = EntryMode.Create(start, end) },
                    onOpen = { sheet = EntryMode.Edit(it) },
                    end = viewPick,
                )
            } else {
                StepRow("Recent entries", null, null, null, Modifier.padding(horizontal = 16.dp), end = viewPick)
                ListView(repo, zone, today, now, categories, onOpen = { sheet = EntryMode.Edit(it) }, onContinue = { entry ->
                    val old = repo.timer.value
                    if (old != null && old.isStale()) sheet = EntryMode.Stop(old)
                    else repo.startSoon(continuing(entry), entry.tasks.filter { it.isOpen() }, zone)
                })
            }
        }
        if (section == "tracker" && toast == null) {
            AddActions(if (view == "list") today else date, Modifier.align(Alignment.BottomEnd).padding(16.dp)) {
                // The last hour when looking at today, a morning hour on any other day.
                val end = if (view == "list" || date == today) Instant.ofEpochMilli(now) else dayStart(date, zone).plusSeconds(10 * 3600)
                sheet = EntryMode.Create(end.minusSeconds(3600), end)
            }
        }
        AnimatedVisibility(
            toast != null,
            Modifier.align(Alignment.BottomCenter).padding(16.dp),
            enter = fadeIn() + slideInVertically { it },
            exit = fadeOut() + slideOutVertically { it },
        ) {
            val shown = toast ?: return@AnimatedVisibility
            Row(
                Modifier.fillMaxWidth().background(Tokens.signal, RoundedCornerShape(24.dp)).padding(start = 18.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(shown.text, style = Type.bodySmall.copy(color = Tokens.onSignal), modifier = Modifier.weight(1f).padding(vertical = 10.dp))
                shown.undoId?.let { id ->
                    LButton("Undo", {
                        toast = null
                        scope.launch {
                            try {
                                error = null
                                repo.undo(id)
                            } catch (e: CancellationException) {
                                throw e
                            } catch (e: Exception) {
                                error = describe(e)
                            }
                        }
                    })
                }
            }
        }
    }
    LaunchedEffect(toast) {
        if (toast != null) {
            delay(8000)
            toast = null
        }
    }
    sheet?.let { mode ->
        EntrySheet(repo, zone, mode, { sheet = null }, onResolved = { toast = Toast(it.describe(), it.undoId) })
    }
}

private val hourHeight = 64.dp
private val gutter = 52.dp
private const val HOUR_MS = 3_600_000L

private fun colorOf(entry: Entry, categories: List<Category>) =
    categories.firstOrNull { it.id == entry.categoryId }?.let { categoryColors[it.color] } ?: noCategory

@Composable
private fun DayView(
    repo: ChronicleRepository,
    zone: ZoneId,
    date: String,
    today: String,
    now: Long,
    categories: List<Category>,
    scroll: ScrollState,
    onDate: (String) -> Unit,
    onCreate: (Instant, Instant) -> Unit,
    onOpen: (Entry) -> Unit,
    end: @Composable RowScope.() -> Unit,
) {
    val day = load(repo, date) { repo.entries(date, date) }
    val from = dayStart(date, zone).toEpochMilli()
    val to = dayStart(Dates.addDays(date, 1), zone).toEpochMilli()
    val placed = placeDay(day.data.orEmpty(), from, to, now)
    val hours = ((to - from) / HOUR_MS).toInt()
    val total = placed.sumOf { it.end - it.start }

    val focus = focusOf(inFocus(day.data.orEmpty(), categories), DateRange(date, date), zone, now)?.let { " · ${it.percent}% focus" }.orEmpty()
    StepRow(
        if (date == today) "Today" else Dates.short(date, today),
        if (total > 0) duration(total) + focus else "Nothing tracked",
        { onDate(Dates.addDays(date, -1)) }, { onDate(Dates.addDays(date, 1)) },
        Modifier.padding(horizontal = 16.dp), canGoNext = date < today, onTitle = { onDate(today) }, end = end,
    )
    day.error?.let {
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            ErrorNote(it)
            LButton("Try again", day.retry)
        }
    }

    val density = LocalDensity.current
    val hourPx = with(density) { hourHeight.toPx() }
    LaunchedEffect(date) {
        // Open with the current time in view today, and with the morning in view otherwise.
        val hour = if (date == today) minutesOf(Instant.ofEpochMilli(now), zone) / 60 - 3 else 7
        scroll.scrollTo((hour.coerceAtLeast(0) * hourPx).toInt())
    }
    val create by rememberUpdatedState(onCreate)

    Box(Modifier.fillMaxSize().verticalScroll(scroll).testTag("timeline")) {
        BoxWithConstraints(
            Modifier.fillMaxWidth().padding(top = 10.dp, bottom = 88.dp, end = 16.dp).height(hourHeight * hours)
                .drawBehind {
                    for (i in 0..hours) drawLine(Tokens.line, Offset(gutter.toPx(), i * hourPx), Offset(size.width, i * hourPx))
                }
                .pointerInput(from, to, day.data) {
                    detectTapGestures { at ->
                        // A tap between two entries fills the whole gap.
                        val gap = gapAt(placed.map { it.entry }, from + (at.y / hourPx * HOUR_MS).toLong(), System.currentTimeMillis())
                        if (gap != null) {
                            create(Instant.ofEpochMilli(gap.first), Instant.ofEpochMilli(gap.second))
                            return@detectTapGestures
                        }
                        // Snapped to the quarter hour that was tapped.
                        val quarter = (at.y / (hourPx / 4)).toLong()
                        val start = from + quarter * 15 * 60_000
                        if (start < System.currentTimeMillis()) create(Instant.ofEpochMilli(start), Instant.ofEpochMilli(start + HOUR_MS))
                    }
                },
        ) {
            for (i in 0 until hours) {
                Text(
                    clock(minutesOf(Instant.ofEpochMilli(from + i * HOUR_MS), zone)),
                    style = Type.label.copy(color = Tokens.text3),
                    modifier = Modifier.offset(x = 12.dp, y = hourHeight * i - 8.dp),
                )
            }
            val lane = maxWidth - gutter
            placed.forEach { block ->
                val top = hourHeight * ((block.start - from).toFloat() / HOUR_MS)
                val drawn = drawnEnd(block, placed, (HOUR_MS * (22.dp / hourHeight)).toLong())
                val height = (hourHeight * ((drawn - block.start).toFloat() / HOUR_MS)).coerceAtLeast(8.dp)
                val width = lane / block.cols
                val running = block.entry.end == null
                Row(
                    Modifier.offset(x = gutter + width * block.col, y = top).width(width).height(height)
                        .padding(horizontal = 2.dp, vertical = if (height < 22.dp) 0.dp else 1.dp)
                        .unsaved(block.entry.id, if (running) Tokens.onSignal else Tokens.text)
                        .card(if (running) Tokens.signal else Tokens.surface, RoundedCornerShape(12.dp))
                        .clip(RoundedCornerShape(12.dp))
                        .clickable { onOpen(block.entry) }
                        .semantics { contentDescription = "Entry ${block.entry.label()}" },
                ) {
                    Box(Modifier.width(5.dp).height(height).background(colorOf(block.entry, categories)))
                    Column(Modifier.padding(horizontal = 8.dp, vertical = if (height < 40.dp) 0.dp else 6.dp)) {
                        Text(
                            block.entry.label(),
                            style = Type.bodySmall.copy(color = if (running) Tokens.onSignal else Tokens.text, fontWeight = Type.strong)
                                .let { if (height < 18.dp) it.copy(fontSize = 9.sp, lineHeight = 9.sp) else it },
                            maxLines = 1, overflow = TextOverflow.Ellipsis,
                        )
                        if (height >= 48.dp) {
                            Text(
                                if (running) "running" else duration(block.end - block.start) + if (block.entry.overlaps) " · overlaps" else "",
                                style = Type.label.copy(color = if (block.entry.overlaps) Tokens.warn else if (running) Tokens.onSignal.copy(alpha = 0.6f) else Tokens.text2),
                                maxLines = 1,
                            )
                        }
                    }
                }
            }
            if (now in from until to) {
                Box(
                    Modifier.offset(x = gutter - 4.dp, y = hourHeight * ((now - from).toFloat() / HOUR_MS) - 4.dp)
                        .size(8.dp).background(Tokens.danger, CircleShape),
                )
            }
        }
    }
}

@Composable
private fun ListView(
    repo: ChronicleRepository,
    zone: ZoneId,
    today: String,
    now: Long,
    categories: List<Category>,
    onOpen: (Entry) -> Unit,
    onContinue: (Entry) -> Unit,
) {
    var days by rememberSaveable { mutableStateOf(30) }
    val from = Dates.addDays(today, -(days - 1L))
    val history = load(repo, from to today) { repo.entries(from, today) }
    val groups = history.data.orEmpty()
        .sortedByDescending { it.startMs() }
        .groupBy { dateOf(Instant.ofEpochMilli(it.startMs()), zone) }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 6.dp, bottom = 88.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        history.error?.let { message ->
            item {
                ErrorNote(message)
                LButton("Try again", history.retry)
            }
        }
        if (history.data?.isEmpty() == true) {
            item { Text("No time tracked in the last $days days.", style = Type.bodySmall, modifier = Modifier.padding(vertical = 24.dp)) }
        }
        groups.forEach { (day, entries) ->
            item(key = "day-$day") {
                Row(Modifier.fillMaxWidth().padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Label(if (day == today) "Today" else Dates.short(day, today), Modifier.weight(1f), color = Tokens.text)
                    Label(duration(entries.sumOf { it.endMs(now) - it.startMs() }))
                }
            }
            items(entries, key = { it.id }) { entry ->
                Row(
                    Modifier.fillMaxWidth().unsaved(entry.id).card().clickable { onOpen(entry) }.padding(start = 18.dp, end = 8.dp, top = 10.dp, bottom = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Box(Modifier.size(12.dp).background(colorOf(entry, categories), CircleShape))
                    Column(Modifier.weight(1f)) {
                        Text(entry.label(), style = Type.body, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        val start = clock(minutesOf(Instant.ofEpochMilli(entry.startMs()), zone))
                        val end = entry.end?.let { clock(minutesOf(Instant.parse(it), zone)) } ?: "now"
                        Text(
                            listOfNotNull("$start – $end", entry.focus?.let { "$it% focus" }, entry.goalNames().ifEmpty { null }, "overlaps".takeIf { entry.overlaps }).joinToString(" · "),
                            style = Type.label.copy(color = if (entry.overlaps) Tokens.warn else Tokens.text2),
                            maxLines = 1, overflow = TextOverflow.Ellipsis,
                        )
                    }
                    Text(duration(entry.endMs(now) - entry.startMs()), style = Type.mono.copy(color = Tokens.text))
                    if (entry.end != null) IconTap(Icons.Rounded.PlayArrow, "Continue ${entry.label()}", { onContinue(entry) })
                }
            }
        }
        if (history.data != null && days < 360) {
            item { LButton("Show older", { days = (days + 60).coerceAtMost(360) }, Modifier.fillMaxWidth()) }
        }
    }
}

/** One button over the tracker that unfolds into everything that can be added to the day. */
@Composable
private fun AddActions(date: String, modifier: Modifier, onEntry: () -> Unit) {
    val slots = dev.lesfric.core.ui.LocalCaptureSlots.current
    var open by remember { mutableStateOf(false) }
    var request by remember { mutableStateOf<dev.lesfric.core.ui.CaptureRequest?>(null) }
    BackHandler(enabled = open) { open = false }
    Column(modifier, horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        AnimatedVisibility(open, enter = fadeIn() + slideInVertically { it / 4 }, exit = fadeOut() + slideOutVertically { it / 4 }) {
            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (slots != null) listOf("event" to "Event", "thought" to "Thought", "feeling" to "Feeling").forEach { (kind, label) ->
                    LButton("+  $label", {
                        open = false
                        request = dev.lesfric.core.ui.CaptureRequest(kind, date = date)
                    })
                }
                // Holds its own form, so it stays until that closes.
                LocalPeopleSlots.current?.TrackerAction(date) { open = false }
                LButton("+  Time entry", {
                    open = false
                    onEntry()
                }, variant = Variant.Primary)
            }
        }
        Box(
            Modifier.size(56.dp).card(Tokens.signal, CircleShape).clip(CircleShape).clickable { open = !open }
                .semantics { contentDescription = if (open) "Close" else "Add" },
            contentAlignment = Alignment.Center,
        ) { Icon(if (open) Icons.Rounded.Close else Icons.Rounded.Add, null, tint = Tokens.onSignal) }
    }
    request?.let { current -> slots?.Form(current) { request = null } }
}
