package dev.lesfric.feature.reflect.chronicle.ui

import androidx.compose.runtime.CompositionLocalProvider
import dev.lesfric.core.ui.LocalFixedWeek
import dev.lesfric.core.ui.pageScroll
import dev.lesfric.core.network.weekPeriod
import java.time.Instant
import androidx.compose.runtime.mutableIntStateOf
import dev.lesfric.core.ui.Pick
import dev.lesfric.core.ui.StepRow
import dev.lesfric.core.network.Period
import dev.lesfric.core.network.FIRST_DATE
import android.content.ClipData
import android.content.Context
import android.content.Intent
import androidx.compose.runtime.rememberCoroutineScope
import androidx.core.content.FileProvider
import kotlinx.coroutines.launch
import java.io.File
import java.io.IOException
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import dev.lesfric.feature.reflect.chronicle.domain.Focus
import dev.lesfric.feature.reflect.chronicle.domain.Totals
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.DateField
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card
import dev.lesfric.feature.reflect.chronicle.data.Category
import dev.lesfric.feature.reflect.chronicle.data.ChronicleRepository
import dev.lesfric.feature.reflect.chronicle.data.Entry
import dev.lesfric.feature.reflect.chronicle.data.shares
import dev.lesfric.feature.reflect.chronicle.domain.focusOf
import dev.lesfric.feature.reflect.chronicle.domain.startMs
import dev.lesfric.feature.reflect.chronicle.domain.Bucket
import dev.lesfric.feature.reflect.chronicle.domain.DateRange
import dev.lesfric.feature.reflect.chronicle.domain.Group
import dev.lesfric.feature.reflect.chronicle.domain.breakdown
import dev.lesfric.feature.reflect.chronicle.domain.buckets
import dev.lesfric.feature.reflect.chronicle.domain.duration
import dev.lesfric.feature.reflect.chronicle.domain.groupings
import dev.lesfric.feature.reflect.chronicle.domain.heatmap
import dev.lesfric.feature.reflect.chronicle.domain.toCsv
import dev.lesfric.feature.reflect.chronicle.domain.totals
import java.time.ZoneId
import kotlin.math.abs
import kotlin.math.roundToInt

/** Time statistics for a period: all tracked time, or one category's. */
@Composable
internal fun StatsView(repo: ChronicleRepository, zone: ZoneId, today: String, now: Long, categoryId: String? = null) {
    val week = LocalFixedWeek.current
    var unit by rememberSaveable { mutableStateOf("week") }
    var offset by rememberSaveable { mutableIntStateOf(week?.let { weekPeriod(it, today).offset } ?: 0) }
    var from by rememberSaveable { mutableStateOf(Dates.addDays(today, -29)) }
    var to by rememberSaveable { mutableStateOf(today) }
    val period = Period(unit, offset)
    val everything = unit == "all time"
    val chosen = if (unit == "custom") DateRange(from, to)
    else period.span(today)?.let { DateRange(it.from, it.to) } ?: DateRange(FIRST_DATE, today)
    val valid = chosen.from <= chosen.to
    val asked = if (valid) chosen else DateRange(today, today)
    val before = period.previous(today)?.let { DateRange(it.from, it.to) } ?: asked.previous()
    val categories = load(repo, "categories") { repo.categories() }.data.orEmpty()
    val current = load(repo, asked) { repo.entries(asked.from, asked.to) }
    val previous = load(repo, before) { repo.entries(before.from, before.to) }
    // On a category's own page, only the shares of the entries that went to it.
    fun keep(list: List<Entry>?) = if (categoryId == null) list.orEmpty() else list.orEmpty().flatMap { it.shares() }.filter {
        if (categoryId == NO_CATEGORY) it.categoryId == null else it.categoryId == categoryId
    }
    // Only a running timer makes the figures move with the clock.
    val at = if (current.data.orEmpty().any { it.end == null }) now else 0L
    val asking = listOf(unit, asked, categoryId)
    // A year of entries takes a while to add up, so never on the UI thread.
    val computed by produceState<Figures?>(null, asking, current.data, previous.data, categories, at) {
        value = withContext(Dispatchers.Default) {
            val entries = keep(current.data)
            // All time starts where the records do, and has nothing before it.
            val range = if (!everything) asked else DateRange(
                entries.minOfOrNull { it.startMs() }?.let { Instant.ofEpochMilli(it).atZone(zone).toLocalDate().toString() } ?: today,
                today,
            )
            // Leisure isn't work to be focused on, so it stays out of the figure.
            val leisure = categories.filter { it.leisure }.map { it.id }.toSet()
            Figures(
                asking, current.data != null, entries, range,
                totals(entries, range, zone, at),
                totals(if (everything) emptyList() else keep(previous.data), before, zone, at),
                focusOf(entries.flatMap { it.shares() }.filterNot { it.categoryId in leisure }, range, zone, at),
                buckets(entries, range, zone, at),
                heatmap(entries, range, zone, at),
            )
        }
    }
    // Not the last period's numbers under this one's name.
    val result = computed?.takeIf { it.asking == asking }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var exportError by remember { mutableStateOf<String?>(null) }

    Column(
        Modifier.pageScroll().then(if (week == null) Modifier.padding(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 40.dp) else Modifier),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (week == null) StepRow(
            period.label(today).replaceFirstChar { it.uppercase() }, null,
            if (period.steps) ({ offset -= 1 }) else null,
            if (period.steps) ({ offset += 1 }) else null,
            canGoNext = offset < 0,
        ) {
            Pick("Period", listOf("week", "month", "year", "all time", "custom"), unit, {
                unit = it
                offset = 0
            }, Modifier.padding(start = 6.dp))
        }
        if (unit == "custom") {
            DateField("From", from) { if (it != null) from = it }
            DateField("To", to) { if (it != null) to = it }
            if (!valid) ErrorNote("Pick a start date before the end date.")
        }
        ErrorNote(current.error ?: previous.error)

        if (result == null || (!result.loaded && current.error == null)) {
            Text("Adding it up…", style = Type.bodySmall)
            return@Column
        }
        val entries = result.entries
        val range = result.range
        val sum = result.sum
        val past = result.past

        val figures = listOf(
            Triple("Total tracked", duration(sum.total), sum.total to past.total),
            Triple("Daily average", duration(sum.perDay), sum.perDay to past.perDay),
            Triple("Days tracked", "${sum.daysTracked} / ${range.days}", sum.daysTracked.toLong() to past.daysTracked.toLong()),
            Triple("Time entries", "${sum.entries}", sum.entries.toLong() to past.entries.toLong()),
            Triple("Average entry", duration(sum.average), sum.average to past.average),
            Triple("Longest entry", duration(sum.longest), sum.longest to past.longest),
        )
        figures.chunked(2).forEachIndexed { row, pair ->
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                pair.forEachIndexed { i, (label, value, change) ->
                    Figure(label, value, change.first, change.second, hero = row == 0 && i == 0, Modifier.weight(1f))
                }
            }
        }

        result.focus?.let { focus ->
            Text(
                "${focus.percent}% focus · ${duration(focus.distracted)} distracted, measured on ${duration(focus.measured)}",
                style = Type.body,
            )
        }

        if (sum.entries == 0) {
            if (result.loaded) Text("No time tracked in this period.", style = Type.bodySmall)
        } else {
            Trend(result.trend, categories, today)
            Breakdown(entries, categories, range, zone, at, inCategory = categoryId != null)
            Heat(result.heat)
            LButton("Export CSV", {
                scope.launch {
                    try {
                        shareCsv(context, "chronicle-${range.from}-to-${range.to}.csv") { toCsv(entries, categories, zone) }
                        exportError = null
                    } catch (e: IOException) {
                        exportError = "Couldn't write the file"
                    }
                }
            }, Modifier.fillMaxWidth())
            ErrorNote(exportError)
        }
    }
}

/** Shares the CSV as a file: a year of it is too big to hand over as text, which crashes the app. */
private suspend fun shareCsv(context: Context, name: String, csv: () -> String) {
    val file = withContext(Dispatchers.IO) {
        File(context.cacheDir, "export").apply { mkdirs() }.resolve(name).apply { writeText(csv()) }
    }
    // The album feature declares this provider, and the export folder in it.
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.photos", file)
    val send = Intent(Intent.ACTION_SEND)
        .setType("text/csv")
        .putExtra(Intent.EXTRA_SUBJECT, name)
        .putExtra(Intent.EXTRA_STREAM, uri)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    // The chooser takes its permission to read from the clip.
    send.clipData = ClipData.newRawUri(name, uri)
    context.startActivity(Intent.createChooser(send, "Export CSV"))
}

/** Everything on the screen that has to be added up from the entries. */
private class Figures(
    val asking: List<Any?>,
    val loaded: Boolean,
    val entries: List<Entry>,
    val range: DateRange,
    val sum: Totals,
    val past: Totals,
    val focus: Focus?,
    val trend: List<Bucket>,
    val heat: Array<LongArray>,
)

/** A year can have thousands of descriptions; more rows than this are shown only on request. */
private const val ROWS = 30

@Composable
private fun Figure(label: String, value: String, now: Long, before: Long, hero: Boolean, modifier: Modifier) {
    val ink = if (hero) Tokens.onSignal else Tokens.text
    Column(modifier.card(if (hero) Tokens.signal else Tokens.surface).padding(16.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(label, style = Type.label.copy(color = ink.copy(alpha = 0.65f)), maxLines = 1)
        Text(value, style = Type.title.copy(color = ink, fontSize = 23.sp, lineHeight = 28.sp), maxLines = 1)
        val change = if (before > 0) ((now - before) * 100.0 / before).roundToInt() else null
        Text(
            when {
                change == null -> "nothing to compare"
                change == 0 -> "same as before"
                else -> "${if (change > 0) "↑" else "↓"} ${abs(change)}% vs before"
            },
            style = Type.label.copy(color = ink.copy(alpha = 0.6f), fontSize = 11.sp),
            maxLines = 1,
        )
    }
}

private fun look(id: String?, categories: List<Category>): Pair<String, Color> {
    val c = categories.firstOrNull { it.id == id } ?: return "No category" to noCategory
    return c.name to (categoryColors[c.color] ?: noCategory)
}

@Composable
private fun Trend(data: List<Bucket>, categories: List<Category>, today: String) {
    val max = data.maxOf { it.total }.coerceAtLeast(1)
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Time per ${data.first().unit}", style = Type.heading, modifier = Modifier.weight(1f))
            Text("peak ${duration(max)}", style = Type.label)
        }
        Canvas(Modifier.fillMaxWidth().height(150.dp)) {
            val slot = size.width / data.size
            val width = minOf(slot * 0.72f, 18.dp.toPx())
            val gap = 1.5.dp.toPx()
            drawLine(Tokens.line, Offset(0f, size.height), Offset(size.width, size.height))
            data.forEachIndexed { i, bucket ->
                var bottom = size.height
                for ((id, ms) in bucket.parts) {
                    val h = size.height * ms / max
                    drawRoundRect(
                        look(id, categories).second,
                        Offset(slot * i + (slot - width) / 2, bottom - h),
                        Size(width, (h - gap).coerceAtLeast(1f)),
                        CornerRadius(3.dp.toPx()),
                    )
                    bottom -= h
                }
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(Dates.short(data.first().from, today), style = Type.label)
            if (data.size > 1) Text(Dates.short(data.last().from, today), style = Type.label)
        }
        val ids = data.flatMap { b -> b.parts.map { it.first } }.distinct()
        if (ids.size > 1) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                ids.forEach { id ->
                    val (name, color) = look(id, categories)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(Modifier.size(10.dp).background(color, CircleShape))
                        Text(name, style = Type.label)
                    }
                }
            }
        }
    }
}

@Composable
private fun Breakdown(entries: List<Entry>, categories: List<Category>, range: DateRange, zone: ZoneId, now: Long, inCategory: Boolean) {
    var by by rememberSaveable { mutableStateOf(if (inCategory) "goal" else "category") }
    val groups by produceState(emptyList<Group>(), entries, by, categories, range, now) {
        value = withContext(Dispatchers.Default) { breakdown(entries, by, categories, range, zone, now) }
    }
    var shown by remember(by, range) { mutableIntStateOf(ROWS) }
    val total = groups.sumOf { it.ms }.coerceAtLeast(1)
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Where it went", style = Type.heading)
        Choice("Group by", groupings.filter { !inCategory || it.first != "category" }, by) { by = it }
        groups.take(shown).forEach { group ->
            val color = if (group.categoryId != null) look(group.categoryId, categories).second else Tokens.signal
            GroupRow(by, group, total, color)
        }
        if (groups.size > shown) {
            LButton("Show more · ${groups.size - shown} left", { shown += ROWS }, Modifier.fillMaxWidth())
        }
    }
}

@Composable
private fun GroupRow(by: String, group: Group, total: Long, color: Color) {
    var open by remember(by, group.name) { mutableStateOf(false) }
    val share = group.ms.toFloat() / total
    Column(
        Modifier.fillMaxWidth().background(Tokens.raised, androidx.compose.foundation.shape.RoundedCornerShape(20.dp))
            .clickable(enabled = group.children.isNotEmpty()) { open = !open }
            .animateContentSize().padding(horizontal = 14.dp, vertical = 11.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(group.name, style = Type.body.copy(fontWeight = Type.strong), modifier = Modifier.weight(1f))
            Text(duration(group.ms), style = Type.mono.copy(color = Tokens.text))
            Text("${(share * 100).roundToInt()}%", style = Type.mono)
        }
        Box(Modifier.fillMaxWidth().height(6.dp).background(Tokens.line, Pill)) {
            Box(Modifier.fillMaxWidth(share).height(6.dp).background(color, Pill))
        }
        if (open) {
            group.children.take(ROWS).forEach { child ->
                Row(Modifier.padding(start = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(child.name, style = Type.bodySmall.copy(color = Tokens.text), modifier = Modifier.weight(1f))
                    Text(duration(child.ms), style = Type.mono)
                }
            }
            if (group.children.size > ROWS) {
                Text("and ${group.children.size - ROWS} more", style = Type.bodySmall, modifier = Modifier.padding(start = 10.dp))
            }
        }
    }
}

private val weekdays = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")

@Composable
private fun Heat(grid: Array<LongArray>) {
    val max = grid.maxOf { it.max() }.coerceAtLeast(1)
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("When you work", style = Type.heading)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Column {
                weekdays.forEach {
                    Box(Modifier.width(28.dp).height(20.dp), contentAlignment = Alignment.CenterStart) {
                        Text(it, style = Type.label.copy(fontSize = 10.sp))
                    }
                }
            }
            Canvas(Modifier.weight(1f).height(140.dp)) {
                val cell = Size(size.width / 24, size.height / 7)
                val gap = 1.5.dp.toPx()
                grid.forEachIndexed { day, hours ->
                    hours.forEachIndexed { hour, ms ->
                        val strength = if (ms > 0) 0.12f + 0.88f * ms / max else 0f
                        drawRoundRect(
                            lerp(Tokens.raised, Tokens.signal, strength),
                            Offset(cell.width * hour + gap / 2, cell.height * day + gap / 2),
                            Size(cell.width - gap, cell.height - gap),
                            CornerRadius(3.dp.toPx()),
                        )
                    }
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(start = 34.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            listOf("00", "06", "12", "18", "24").forEach { Text(it, style = Type.label.copy(fontSize = 10.sp, color = Tokens.text3)) }
        }
    }
}

/** The time statistics of the week starting on [week], inside the week review. */
@Composable
fun WeekTimeStats(repo: ChronicleRepository, timezone: String, week: String) {
    val zone = remember(timezone) { ZoneId.of(timezone) }
    CompositionLocalProvider(LocalFixedWeek provides week) {
        StatsView(repo, zone, Dates.today(timezone), remember { System.currentTimeMillis() })
    }
}
