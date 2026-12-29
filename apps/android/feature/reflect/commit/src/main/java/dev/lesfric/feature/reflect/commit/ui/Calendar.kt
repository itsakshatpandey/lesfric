package dev.lesfric.feature.reflect.commit.ui

import androidx.compose.material.icons.rounded.KeyboardArrowDown
import dev.lesfric.core.ui.matches
import dev.lesfric.core.ui.SearchChoice
import dev.lesfric.feature.reflect.commit.domain.openForPlanning
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.key
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.sp
import dev.lesfric.feature.reflect.commit.data.CalendarDays
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.floor
import kotlin.math.roundToInt
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.DateField
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Shape
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import dev.lesfric.feature.reflect.commit.data.CommitRepository
import dev.lesfric.feature.reflect.commit.data.Scheduled
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.LocalDate

internal fun clockOf(minutes: Int) = "%02d:%02d".format(minutes / 60, minutes % 60)

private fun minutesOf(text: String): Int? {
    val m = Regex("""^(\d{1,2}):(\d{2})$""").matchEntire(text.trim()) ?: return null
    val (h, min) = m.destructured
    val total = h.toInt() * 60 + min.toInt()
    return total.takeIf { min.toInt() < 60 && total <= 1440 }
}

private sealed interface ScheduleSheet {
    data class New(val date: String, val taskId: String = "", val start: Int? = null, val end: Int? = null) : ScheduleSheet
    data class Edit(val item: Scheduled) : ScheduleSheet
}

/** What is under the finger: a plan that is already on the calendar, or a task from the shelf. */
private class Dragged(val name: String, val itemId: String?, val taskId: String, val grab: Int, val length: Int)

private class Placement(val date: String, val start: Int?, val end: Int?)

/** Keeps track of a drag, and of where the things it can land on are. All positions are in root coordinates. */
private class DragState {
    var item by mutableStateOf<Dragged?>(null)
    var at by mutableStateOf(Offset.Zero)
    var origin by mutableStateOf(Offset.Zero)
    var viewport = Rect.Zero
    var body = Offset.Zero
    var allDay = Rect.Zero
    var columnWidth = 1f
    var gutter = 0f
    var minutePx = 1f
    var dates: List<String> = emptyList()
    val cells = mutableMapOf<String, Rect>()
    var month = false

    /** Where letting go now would put the dragged thing, or null if nowhere. */
    fun target(): Placement? {
        val dragged = item ?: return null
        if (month) {
            val date = cells.entries.firstOrNull { it.value.contains(at) }?.key ?: return null
            return Placement(date, null, null)
        }
        val index = floor((at.x - body.x - gutter) / columnWidth).toInt()
        val date = dates.getOrNull(index) ?: return null
        if (allDay.contains(at)) return Placement(date, null, null)
        if (!viewport.contains(at)) return null
        val raw = (at.y - body.y) / minutePx - dragged.grab
        val start = ((raw / 15).roundToInt() * 15).coerceIn(0, 1440 - dragged.length)
        return Placement(date, start, start + dragged.length)
    }
}

/** Long-press to pick something up, move it, let go to drop it. */
@Composable
private fun Modifier.draggableItem(state: DragState, make: (grabPx: Float) -> Dragged, onDrop: (Dragged, Placement) -> Unit): Modifier {
    val current by rememberUpdatedState(make)
    val drop by rememberUpdatedState(onDrop)
    var coordinates by remember { mutableStateOf<LayoutCoordinates?>(null) }
    val haptics = LocalHapticFeedback.current
    return onGloballyPositioned { coordinates = it }.pointerInput(state) {
        detectDragGesturesAfterLongPress(
            onDragStart = { offset ->
                val c = coordinates
                if (c != null && c.isAttached) {
                    haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                    state.at = c.localToRoot(offset)
                    state.item = current(offset.y)
                }
            },
            onDrag = { change, amount ->
                change.consume()
                state.at += amount
            },
            onDragEnd = {
                val dragged = state.item
                val target = state.target()
                state.item = null
                if (dragged != null && target != null) drop(dragged, target)
            },
            onDragCancel = { state.item = null },
        )
    }
}

private val views = listOf("day", "3 days", "week", "month")
private val hourHeight = 56.dp
private val gutterWidth = 40.dp

private fun monthName(date: String): String =
    LocalDate.parse(date).format(DateTimeFormatter.ofPattern("MMMM yyyy", Locale.US))

/** The calendar: plans on a time grid or a month, which can be dragged around. */
@Composable
internal fun CalendarView(repo: CommitRepository, today: String) {
    var view by rememberSaveable { mutableStateOf("3 days") }
    var date by rememberSaveable { mutableStateOf(today) }
    var sheet by remember { mutableStateOf<ScheduleSheet?>(null) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    val scope = rememberCoroutineScope()
    val drag = remember { DragState() }

    val monday = Dates.addDays(date, -(LocalDate.parse(date).dayOfWeek.value - 1L))
    val first = LocalDate.parse(date).withDayOfMonth(1)
    val dates = when (view) {
        "day" -> listOf(date)
        "3 days" -> (0L..2L).map { Dates.addDays(date, it) }
        "week" -> (0L..6L).map { Dates.addDays(monday, it) }
        else -> {
            val start = first.minusDays(first.dayOfWeek.value - 1L)
            val weeks = (first.dayOfWeek.value - 1 + first.lengthOfMonth() + 6) / 7
            (0L until weeks * 7L).map { start.plusDays(it).toString() }
        }
    }
    val loaded = load(repo, dates.first() to dates.last()) { repo.calendar(dates.first(), dates.last()) }
    val open = load(repo, "shelf") { repo.allTasks(open = true) }

    // A dropped plan shows in its new place straight away, until the server's answer arrives.
    var moved by remember { mutableStateOf(mapOf<String, Placement>()) }
    LaunchedEffect(loaded.data) { moved = emptyMap() }
    val data = loaded.data?.let { d ->
        d.copy(scheduled = d.scheduled.map { item ->
            moved[item.id]?.let { item.copy(date = it.date, start = it.start, end = it.end) } ?: item
        })
    }

    fun drop(dragged: Dragged, to: Placement) {
        val id = dragged.itemId
        if (id != null) moved = moved + (id to to)
        scope.launch {
            try {
                error = null
                val body = buildJsonObject {
                    if (id == null) put("taskId", dragged.taskId)
                    put("date", to.date)
                    put("start", JsonPrimitive(to.start))
                    put("end", JsonPrimitive(to.end))
                }
                if (id == null) repo.schedule(body) else repo.reschedule(id, body)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (id != null) moved = moved - id
                error = e
            }
        }
    }

    fun move(steps: Int) {
        date = when (view) {
            "month" -> first.plusMonths(steps.toLong()).toString()
            "week" -> Dates.addDays(date, 7L * steps)
            "3 days" -> Dates.addDays(date, 3L * steps)
            else -> Dates.addDays(date, steps.toLong())
        }
    }

    drag.month = view == "month"
    drag.dates = dates
    Box(Modifier.onGloballyPositioned { drag.origin = it.positionInRoot() }) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            dev.lesfric.core.ui.Segmented(views, view, { view = it })
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowLeft, "Previous", { move(-1) }, filled = false)
                Text(
                    when (view) {
                        "month" -> monthName(date)
                        "day" -> if (date == today) "Today" else Dates.short(date, today)
                        else -> "${Dates.short(dates.first(), today)} – ${Dates.short(dates.last(), today)}"
                    },
                    style = Type.heading, modifier = Modifier.weight(1f), textAlign = TextAlign.Center,
                )
                if (date != today) LButton("Today", { date = today }, variant = Variant.Ghost)
                IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowRight, "Next", { move(1) }, filled = false)
            }
            LButton("+  Schedule a task", { sheet = ScheduleSheet.New(if (view == "month") today else date) }, Modifier.fillMaxWidth(), variant = Variant.Primary)
            loaded.error?.let { ErrorNote(it) }
            WriteError(error)

            val shelf = open.data.orEmpty()
            if (shelf.isNotEmpty()) {
                Label("Hold a task and drag it in")
                Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    shelf.forEach { task ->
                        key(task.id) {
                            Text(
                                task.name, style = Type.bodySmall.copy(color = Tokens.text), maxLines = 1, overflow = TextOverflow.Ellipsis,
                                modifier = Modifier
                                    .draggableItem(drag, { Dragged(task.name, null, task.id, 0, 60) }, ::drop)
                                    .card(Tokens.surface, Pill)
                                    .clickable { sheet = ScheduleSheet.New(if (view == "month") today else date, task.id) }
                                    .widthIn(max = 200.dp).padding(horizontal = 14.dp, vertical = 10.dp),
                            )
                        }
                    }
                }
            }

            if (view == "month") {
                MonthGrid(drag, dates, date, today, data, ::drop, onDay = {
                    date = it
                    view = "day"
                }, onItem = { sheet = ScheduleSheet.Edit(it) })
            } else {
                TimeGrid(
                    drag, dates, today, data, ::drop,
                    onItem = { sheet = ScheduleSheet.Edit(it) },
                    onNew = { sheet = it },
                    onResize = { item, end -> drop(Dragged(item.task.name, item.id, item.task.id, 0, 0), Placement(item.date, item.start, end)) },
                )
            }
        }

        DragGhost(drag, today)
    }

    when (val s = sheet) {
        is ScheduleSheet.New -> ScheduleForm(repo, null, s.date, s.taskId, s.start, s.end) { sheet = null }
        is ScheduleSheet.Edit -> ScheduleForm(repo, s.item, s.item.date) { sheet = null }
        null -> Unit
    }
}

/**
 * One day of the calendar, for showing on another feature's page. [version] is anything that
 * changes when that page has written to the calendar, so that this reloads.
 */
@Composable
fun DayTimeline(repo: CommitRepository, date: String, today: String, version: Any?) {
    var sheet by remember { mutableStateOf<ScheduleSheet?>(null) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    val scope = rememberCoroutineScope()
    val drag = remember { DragState() }
    val loaded = load(repo, date) { repo.calendar(date, date) }
    // Only a change since the first load, or opening the page would fetch the day twice.
    var seen by remember(date) { mutableStateOf(version) }
    LaunchedEffect(version) {
        if (version != seen) {
            seen = version
            loaded.retry()
        }
    }

    fun drop(dragged: Dragged, to: Placement) {
        val id = dragged.itemId
        scope.launch {
            try {
                error = null
                val body = buildJsonObject {
                    if (id == null) put("taskId", dragged.taskId)
                    put("date", to.date)
                    put("start", JsonPrimitive(to.start))
                    put("end", JsonPrimitive(to.end))
                }
                if (id == null) repo.schedule(body) else repo.reschedule(id, body)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e
            }
        }
    }

    drag.month = false
    drag.dates = listOf(date)
    Box(Modifier.onGloballyPositioned { drag.origin = it.positionInRoot() }) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Calendar", style = Type.heading)
            loaded.error?.let { ErrorNote(it) }
            WriteError(error)
            TimeGrid(
                drag, listOf(date), today, loaded.data, ::drop,
                onItem = { sheet = ScheduleSheet.Edit(it) },
                onNew = { sheet = it },
                onResize = { item, end -> drop(Dragged(item.task.name, item.id, item.task.id, 0, 0), Placement(item.date, item.start, end)) },
                height = 320.dp,
            )
        }
        DragGhost(drag, today)
    }

    when (val s = sheet) {
        is ScheduleSheet.New -> ScheduleForm(repo, null, s.date, s.taskId, s.start, s.end) { sheet = null }
        is ScheduleSheet.Edit -> ScheduleForm(repo, s.item, s.item.date) { sheet = null }
        null -> Unit
    }
}

/** The thing being dragged follows the finger, with where it will land written on it. */
@Composable
private fun DragGhost(drag: DragState, today: String) {
    val dragged = drag.item ?: return
    val target = drag.target()
    Column(
        Modifier
            .offset {
                val p = drag.at - drag.origin
                IntOffset((p.x - 60.dp.toPx()).roundToInt(), (p.y - 64.dp.toPx()).roundToInt())
            }
            .width(150.dp)
            .background(Tokens.signal.copy(alpha = 0.92f), RoundedCornerShape(14.dp))
            .padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        Text(dragged.name, style = Type.bodySmall.copy(color = Tokens.onSignal), maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(
            when {
                target == null -> "Drop on the calendar"
                target.start == null -> "${Dates.short(target.date, today)} · any time"
                else -> "${Dates.short(target.date, today)} · ${clockOf(target.start)}"
            },
            style = Type.label.copy(color = Tokens.onSignal.copy(alpha = 0.7f)),
        )
    }
}

@Composable
private fun TimeGrid(
    drag: DragState,
    dates: List<String>,
    today: String,
    data: CalendarDays?,
    onDrop: (Dragged, Placement) -> Unit,
    onItem: (Scheduled) -> Unit,
    onNew: (ScheduleSheet.New) -> Unit,
    onResize: (Scheduled, Int) -> Unit,
    height: Dp = 460.dp,
) {
    val density = LocalDensity.current
    val minutePx = with(density) { hourHeight.toPx() } / 60
    drag.minutePx = minutePx
    drag.gutter = with(density) { gutterWidth.toPx() }
    val scroll = rememberScrollState((8 * 60 * minutePx).roundToInt())

    // Scroll the hours when something is dragged close to the top or bottom edge.
    val dragging = drag.item != null
    LaunchedEffect(dragging) {
        if (!dragging) return@LaunchedEffect
        val edge = with(density) { 48.dp.toPx() }
        while (isActive) {
            val v = drag.viewport
            val y = drag.at.y
            when {
                y > v.top && y < v.top + edge -> scroll.scrollBy(-10f)
                y < v.bottom && y > v.bottom - edge -> scroll.scrollBy(10f)
            }
            delay(16)
        }
    }

    Column(Modifier.fillMaxWidth().card().padding(vertical = 8.dp)) {
        // A single day is already named by whatever is around the grid.
        if (dates.size > 1) Row(Modifier.fillMaxWidth()) {
            Box(Modifier.width(gutterWidth))
            dates.forEach { day ->
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    val d = LocalDate.parse(day)
                    Text(d.format(DateTimeFormatter.ofPattern("EEE", Locale.US)), style = Type.label, maxLines = 1)
                    Box(
                        Modifier.size(30.dp).background(if (day == today) Tokens.signal else Color.Transparent, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) { Text("${d.dayOfMonth}", style = Type.bodySmall.copy(color = if (day == today) Tokens.onSignal else Tokens.text)) }
                }
            }
        }
        // Plans without a time, deadlines and repeating tasks.
        Row(Modifier.fillMaxWidth().onGloballyPositioned { drag.allDay = it.boundsInRoot() }.heightIn(min = 40.dp).padding(vertical = 4.dp)) {
            Text("any", style = Type.label, modifier = Modifier.width(gutterWidth).padding(start = 8.dp, top = 6.dp))
            dates.forEach { day ->
                Column(Modifier.weight(1f).padding(horizontal = 2.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    data?.scheduled.orEmpty().filter { it.date == day && it.start == null }.forEach { item ->
                        key(item.id) {
                            MiniChip(
                                item.task.name, Tokens.signal, Tokens.onSignal, item.done,
                                Modifier.draggableItem(drag, { Dragged(item.task.name, item.id, item.task.id, 0, 60) }, onDrop).clickable { onItem(item) },
                            )
                        }
                    }
                    data?.deadlines.orEmpty().filter { it.date == day }.forEach { due ->
                        key("d-${due.task.id}") {
                            MiniChip(
                                "Due: ${due.task.name}", Tokens.raised, Tokens.text, false,
                                Modifier.draggableItem(drag, { Dragged(due.task.name, null, due.task.id, 0, 60) }, onDrop).clickable { onNew(ScheduleSheet.New(day, due.task.id)) },
                            )
                        }
                    }
                    data?.recurring.orEmpty().filter { it.date == day }.forEach { rep ->
                        key("r-${rep.task.id}") {
                            MiniChip(
                                "↻ ${rep.task.name}", Tokens.raised, Tokens.text2, rep.done,
                                Modifier.draggableItem(drag, { Dragged(rep.task.name, null, rep.task.id, 0, 60) }, onDrop).clickable { onNew(ScheduleSheet.New(day, rep.task.id)) },
                            )
                        }
                    }
                }
            }
        }
        Box(Modifier.fillMaxWidth().height(1.dp).background(Tokens.line))
        BoxWithConstraints(
            Modifier.fillMaxWidth().height(height)
                .onGloballyPositioned { drag.viewport = it.boundsInRoot() }
                .verticalScroll(scroll),
        ) {
            val column = (maxWidth - gutterWidth) / dates.size
            drag.columnWidth = with(density) { column.toPx() }
            Box(
                Modifier.fillMaxWidth().height(hourHeight * 24)
                    .onGloballyPositioned { drag.body = it.positionInRoot() }
                    .pointerInput(dates) {
                        detectTapGestures { at ->
                            val x = at.x - drag.gutter
                            val day = if (x < 0) null else dates.getOrNull((x / drag.columnWidth).toInt())
                            if (day != null) {
                                val start = ((at.y / minutePx / 30).toInt() * 30).coerceIn(0, 1380)
                                onNew(ScheduleSheet.New(day, start = start, end = start + 60))
                            }
                        }
                    },
            ) {
                for (hour in 0..23) {
                    Box(Modifier.offset(y = hourHeight * hour).padding(start = gutterWidth).fillMaxWidth().height(1.dp).background(Tokens.line))
                    Text("%02d".format(hour), style = Type.label, modifier = Modifier.offset(y = hourHeight * hour).padding(start = 12.dp))
                }
                dates.forEachIndexed { index, day ->
                    if (index > 0) Box(Modifier.offset(x = gutterWidth + column * index).width(1.dp).fillMaxSize().background(Tokens.line))
                    val timed = data?.scheduled.orEmpty()
                        .filter { it.date == day && it.start != null && it.end != null }
                        .sortedBy { it.start }
                    lanes(timed).forEach { (item, lane, count) ->
                        key(item.id) {
                            val width = (column - 3.dp) / count
                            Block(drag, item, gutterWidth + column * index + width * lane + 1.dp, width, onDrop, onItem, onResize)
                        }
                    }
                }
            }
        }
    }
}

/** Puts plans that overlap side by side. */
private fun lanes(items: List<Scheduled>): List<Triple<Scheduled, Int, Int>> {
    val out = mutableListOf<Triple<Scheduled, Int, Int>>()
    val group = mutableListOf<Pair<Scheduled, Int>>()
    val ends = mutableListOf<Int>()
    fun flush() {
        group.forEach { out += Triple(it.first, it.second, ends.size) }
        group.clear()
        ends.clear()
    }
    for (item in items) {
        if (ends.isNotEmpty() && ends.all { it <= item.start!! }) flush()
        val free = ends.indexOfFirst { it <= item.start!! }
        val lane = if (free >= 0) free else ends.size
        if (free >= 0) ends[free] = item.end!! else ends += item.end!!
        group += item to lane
    }
    flush()
    return out
}

@Composable
private fun Block(
    drag: DragState,
    item: Scheduled,
    x: Dp,
    width: Dp,
    onDrop: (Dragged, Placement) -> Unit,
    onItem: (Scheduled) -> Unit,
    onResize: (Scheduled, Int) -> Unit,
) {
    val start = item.start ?: return
    val end = item.end ?: return
    var stretch by remember(item.start, item.end) { mutableStateOf(0f) }
    fun snappedEnd() = (((end + stretch / drag.minutePx) / 15).roundToInt() * 15).coerceIn(start + 15, 1440)
    val shownEnd = snappedEnd()
    val height = hourHeight * ((shownEnd - start) / 60f)
    Box(
        Modifier.offset(x = x, y = hourHeight * (start / 60f)).width(width).height(maxOf(height, 22.dp))
            .draggableItem(drag, { grabPx -> Dragged(item.task.name, item.id, item.task.id, (grabPx / drag.minutePx).toInt(), end - start) }, onDrop)
            .background(if (item.done) Tokens.raised else Tokens.signal, RoundedCornerShape(10.dp))
            .border(1.dp, Tokens.lineStrong, RoundedCornerShape(10.dp))
            .clickable { onItem(item) },
    ) {
        val ink = if (item.done) Tokens.text2 else Tokens.onSignal
        Column(Modifier.padding(horizontal = 5.dp, vertical = 3.dp)) {
            Text(
                item.task.name,
                style = Type.label.copy(color = ink, textDecoration = if (item.done) TextDecoration.LineThrough else null),
                maxLines = if (height < 48.dp) 1 else 3, overflow = TextOverflow.Ellipsis,
            )
            if (height >= 48.dp) Text("${clockOf(start)}–${clockOf(shownEnd)}", style = Type.label.copy(color = ink.copy(alpha = 0.65f)), maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (height >= 36.dp) {
            val resize by rememberUpdatedState(onResize)
            Box(
                Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(14.dp)
                    .pointerInput(item.id, start, end) {
                        detectVerticalDragGestures(
                            onDragEnd = {
                                val to = snappedEnd()
                                if (to != end) resize(item, to) else stretch = 0f
                            },
                            onDragCancel = { stretch = 0f },
                        ) { change, amount ->
                            change.consume()
                            stretch += amount
                        }
                    },
                contentAlignment = Alignment.Center,
            ) { Box(Modifier.width(18.dp).height(3.dp).background(ink.copy(alpha = 0.45f), Pill)) }
        }
    }
}

@Composable
private fun MiniChip(text: String, fill: Color, ink: Color, done: Boolean, modifier: Modifier) {
    Text(
        text,
        style = Type.label.copy(color = ink, textDecoration = if (done) TextDecoration.LineThrough else null),
        maxLines = 1, overflow = TextOverflow.Ellipsis,
        modifier = modifier.fillMaxWidth().background(fill, RoundedCornerShape(8.dp)).padding(horizontal = 5.dp, vertical = 6.dp),
    )
}

@Composable
private fun MonthGrid(
    drag: DragState,
    dates: List<String>,
    date: String,
    today: String,
    data: CalendarDays?,
    onDrop: (Dragged, Placement) -> Unit,
    onDay: (String) -> Unit,
    onItem: (Scheduled) -> Unit,
) {
    val target = drag.target()?.date
    Column(Modifier.fillMaxWidth().card().padding(6.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Row {
            listOf("M", "T", "W", "T", "F", "S", "S").forEach {
                Text(it, style = Type.label, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
            }
        }
        DisposableEffect(dates) {
            drag.cells.clear()
            onDispose { drag.cells.clear() }
        }
        dates.chunked(7).forEach { week ->
            Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                week.forEach { day -> key(day) {
                    val items = data?.scheduled.orEmpty().filter { it.date == day }.sortedBy { it.start ?: -1 }
                    val due = data?.deadlines.orEmpty().filter { it.date == day }
                    val inMonth = day.take(7) == date.take(7)
                    Column(
                        Modifier.weight(1f).height(98.dp)
                            .onGloballyPositioned { drag.cells[day] = it.boundsInRoot() }
                            .background(if (day == target) Tokens.lineStrong else if (inMonth) Tokens.raised else Color.Transparent, RoundedCornerShape(10.dp))
                            .border(1.dp, if (day == today) Tokens.text else Color.Transparent, RoundedCornerShape(10.dp))
                            .clickable { onDay(day) }
                            .padding(3.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        Text(day.takeLast(2).trimStart('0'), style = Type.label.copy(color = if (inMonth) Tokens.text else Tokens.text3))
                        items.take(3).forEach { item ->
                            key(item.id) {
                                Text(
                                    item.task.name,
                                    style = Type.label.copy(color = Tokens.onSignal, fontSize = 9.sp, lineHeight = 11.sp, textDecoration = if (item.done) TextDecoration.LineThrough else null),
                                    maxLines = 1, overflow = TextOverflow.Clip,
                                    modifier = Modifier.fillMaxWidth()
                                        .draggableItem(drag, { Dragged(item.task.name, item.id, item.task.id, 0, 0) }, { dragged, to ->
                                            // Moving between days in the month keeps the time of day.
                                            onDrop(dragged, Placement(to.date, item.start, item.end))
                                        })
                                        .background(Tokens.signal, RoundedCornerShape(6.dp))
                                        .clickable { onItem(item) }
                                        .padding(horizontal = 3.dp, vertical = 3.dp),
                                )
                            }
                        }
                        val more = items.size - 3 + due.size
                        if (more > 0) Text(if (items.size > 3) "+$more" else "$more due", style = Type.label.copy(fontSize = 9.sp, lineHeight = 11.sp))
                    }
                } }
            }
        }
    }
}

@Composable
private fun ScheduleForm(repo: CommitRepository, item: Scheduled?, initialDate: String, initialTask: String = "", initialStart: Int? = null, initialEnd: Int? = null, onDismiss: () -> Unit) {
    val open = load(repo, "open-tasks") { repo.allTasks(open = true) }
    val goals = load(repo, "all-goals") { repo.allGoals() }
    var taskId by remember { mutableStateOf(item?.task?.id ?: initialTask) }
    var name by remember { mutableStateOf("") }
    // Only a task without a goal has a category of its own. Empty means none.
    var category by remember { mutableStateOf(item?.task?.categoryId.orEmpty()) }
    val fetchCategories = LocalSlots.current.categories
    val categories = load(repo, "task-categories") { fetchCategories?.invoke().orEmpty() }.data.orEmpty()
    var date by remember { mutableStateOf(item?.date ?: initialDate) }
    var start by remember { mutableStateOf((item?.start ?: initialStart)?.let(::clockOf) ?: "") }
    var end by remember { mutableStateOf((item?.end ?: initialEnd)?.let(::clockOf) ?: "") }
    var error by remember { mutableStateOf<Throwable?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    fun run(block: suspend () -> Unit) {
        busy = true
        scope.launch {
            try {
                block()
                onDismiss()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e
                busy = false
            }
        }
    }

    fun save() {
        problem = null
        error = null
        val from = if (start.isBlank()) null else minutesOf(start)
        val to = if (end.isBlank()) null else minutesOf(end)
        problem = when {
            (start.isNotBlank() && from == null) || (end.isNotBlank() && to == null) -> "Write times like 18:30"
            (from == null) != (to == null) -> "Give both a start and an end, or neither"
            from != null && to != null && to <= from -> "The end has to be after the start"
            item == null && taskId.isEmpty() && name.isBlank() -> "Choose a task, or name a new one"
            else -> null
        }
        if (problem != null) return
        run {
            if (item != null) {
                if (item.task.goalId == null && category != item.task.categoryId.orEmpty()) {
                    repo.updateTask(item.task.id, buildJsonObject { put("categoryId", JsonPrimitive(category.ifEmpty { null })) })
                }
                repo.reschedule(item.id, buildJsonObject {
                    put("date", date)
                    put("start", JsonPrimitive(from))
                    put("end", JsonPrimitive(to))
                })
            } else {
                if (taskId.isEmpty()) {
                    taskId = repo.createAnyTask(buildJsonObject {
                        put("name", name.trim())
                        if (category.isNotEmpty()) put("categoryId", category)
                    }).id
                }
                repo.schedule(buildJsonObject {
                    put("taskId", taskId)
                    put("date", date)
                    put("start", JsonPrimitive(from))
                    put("end", JsonPrimitive(to))
                })
            }
        }
    }

    Sheet(if (item == null) "Schedule a task" else item.task.name, onDismiss) {
        if (item == null) {
            val options = listOf("" to "A new task") + openForPlanning(open.data.orEmpty(), goals.data.orEmpty()).map { it.id to (if (it.goalName.isEmpty()) it.name else "${it.name}  ·  ${it.goalName}") }
            SearchChoice("Task", options, taskId) { taskId = it }
            if (taskId.isEmpty()) LTextField("What is it?", name, { name = it })
        }
        if (categories.isNotEmpty() && (if (item == null) taskId.isEmpty() else item.task.goalId == null)) {
            val options = listOf("" to "No category") + categories.filter { !it.archived || it.id == category }.map { it.id to it.name }
            SearchChoice("Category", options, category) { category = it }
        }
        DateField("On", date) { if (it != null) date = it }
        LTextField("From (leave empty for any time)", start, { start = it }, placeholder = "09:00")
        LTextField("Until", end, { end = it }, placeholder = "10:30")
        ErrorNote(problem ?: open.error)
        WriteError(error)
        SheetActions(if (item == null) "Schedule" else "Save", { save() }, onDismiss, enabled = !busy)
        if (item != null && item.task.status != "cancelled") LButton(if (item.done) "Mark not done" else "Mark done", {
            run {
                if (item.task.kind == "recurring") repo.setDone(item.task.id, item.date, !item.done)
                else repo.updateTask(item.task.id, buildJsonObject { put("status", if (item.done) "started" else "completed") })
            }
        }, enabled = !busy)
        if (item != null) LButton("Take off this day", { run { repo.unschedule(item.id) } }, variant = Variant.Ghost, enabled = !busy)
    }
}

/** Every task in one place, with or without a goal. */
@Composable
internal fun AllTasks(repo: CommitRepository, today: String) {
    var filter by rememberSaveable { mutableStateOf("open") }
    var search by rememberSaveable { mutableStateOf("") }
    var folded by rememberSaveable { mutableStateOf(listOf<String>()) }
    var adding by remember { mutableStateOf(false) }
    val tasks = load(repo, "all-tasks") { repo.allTasks(open = null) }
    val shown = tasks.data.orEmpty().filter {
        val closed = it.status == "completed" || it.status == "cancelled"
        when (filter) {
            "open" -> !closed
            "no goal" -> it.goalId == null
            "done" -> closed
            else -> true
        } && matches(search.trim(), it.name, it.description, it.goalName)
    }
    // By goal, with the tasks that have none at the end.
    val groups = shown.groupBy { it.goalId.orEmpty() }.entries.sortedWith(
        compareBy({ it.key.isEmpty() }, { it.value.first().goalName.lowercase() }),
    )
    val searching = search.isNotBlank()
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        dev.lesfric.core.ui.Tabs(listOf("open", "no goal", "done", "all"), filter, { filter = it })
        LTextField("Search tasks", search, { search = it })
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            LButton("+  Task", { adding = true }, Modifier.weight(1f))
            if (!searching && groups.size > 1) {
                val all = groups.all { it.key in folded }
                LButton(if (all) "Expand all" else "Collapse all", { folded = if (all) emptyList() else groups.map { it.key } }, variant = Variant.Ghost)
            }
        }
        tasks.error?.let { ErrorNote(it) }
        if (tasks.data != null && groups.isEmpty()) Text(if (searching) "No task matches." else "No tasks here.", style = Type.bodySmall)
        groups.forEach { (goalId, list) ->
            key(goalId) {
                val name = if (goalId.isEmpty()) "No goal" else list.first().goalName
                // A search shows what it finds, folded or not.
                val expanded = searching || goalId !in folded
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 44.dp)
                        .clickable(enabled = !searching) { folded = if (expanded) folded + goalId else folded - goalId }
                        .semantics { contentDescription = "${if (expanded) "Hide" else "Show"} tasks of $name" },
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(
                        if (expanded) Icons.Rounded.KeyboardArrowDown else Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                        null, tint = Tokens.text2,
                    )
                    Text(name, style = Type.heading, modifier = Modifier.weight(1f, fill = false))
                    Text("${list.size}", style = Type.label)
                }
                if (expanded) TaskList(repo, null, list, today, header = false)
            }
        }
    }
    if (adding) TaskFormSheet(repo, null, null, false) { adding = false }
}
