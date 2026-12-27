package dev.lesfric.feature.reflect.chronicle.ui

import android.content.Intent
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
import dev.lesfric.feature.reflect.chronicle.domain.focusOf
import dev.lesfric.feature.reflect.chronicle.domain.Bucket
import dev.lesfric.feature.reflect.chronicle.domain.DateRange
import dev.lesfric.feature.reflect.chronicle.domain.Group
import dev.lesfric.feature.reflect.chronicle.domain.breakdown
import dev.lesfric.feature.reflect.chronicle.domain.buckets
import dev.lesfric.feature.reflect.chronicle.domain.duration
import dev.lesfric.feature.reflect.chronicle.domain.groupings
import dev.lesfric.feature.reflect.chronicle.domain.heatmap
import dev.lesfric.feature.reflect.chronicle.domain.presetRange
import dev.lesfric.feature.reflect.chronicle.domain.presets
import dev.lesfric.feature.reflect.chronicle.domain.toCsv
import dev.lesfric.feature.reflect.chronicle.domain.totals
import java.time.ZoneId
import kotlin.math.abs
import kotlin.math.roundToInt

/** Time statistics for a period: all tracked time, or one category's. */
@Composable
internal fun StatsView(repo: ChronicleRepository, zone: ZoneId, today: String, now: Long, categoryId: String? = null) {
    var preset by rememberSaveable { mutableStateOf("30") }
    var from by rememberSaveable { mutableStateOf(presetRange("30", today).from) }
    var to by rememberSaveable { mutableStateOf(today) }
    val chosen = if (preset == "custom") DateRange(from, to) else presetRange(preset, today)
    val valid = chosen.from <= chosen.to && chosen.days <= 366
    val range = if (valid) chosen else presetRange("30", today)
    val before = range.previous()

    val categories = load(repo, "categories") { repo.categories() }.data.orEmpty()
    val current = load(repo, range) { repo.entries(range.from, range.to) }
    val previous = load(repo, before) { repo.entries(before.from, before.to) }
    fun keep(list: List<Entry>?) = list.orEmpty().filter {
        categoryId == null || (if (categoryId == NO_CATEGORY) it.categoryId == null else it.categoryId == categoryId)
    }
    val entries = keep(current.data)
    val sum = totals(entries, range, zone, now)
    val past = totals(keep(previous.data), before, zone, now)
    val context = LocalContext.current

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 40.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Choice("Period", presets, preset) { preset = it }
        if (preset == "custom") {
            DateField("From", from) { if (it != null) from = it }
            DateField("To", to) { if (it != null) to = it }
            if (!valid) ErrorNote("Pick a start date before the end date, at most a year apart.")
        } else {
            Text("${Dates.short(range.from, today)} – ${Dates.short(range.to, today)}", style = Type.bodySmall)
        }
        ErrorNote(current.error ?: previous.error)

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

        // Leisure isn't work to be focused on, so it stays out of the figure.
        val leisure = categories.filter { it.leisure }.map { it.id }.toSet()
        focusOf(entries.filterNot { it.categoryId in leisure }, range.dates, zone, now)?.let { focus ->
            Text(
                "${focus.percent}% focus · ${duration(focus.distracted)} distracted, measured on ${duration(focus.measured)}",
                style = Type.body,
            )
        }

        if (sum.entries == 0) {
            if (current.data != null) Text("No time tracked in this period.", style = Type.bodySmall)
        } else {
            Trend(buckets(entries, range, zone, now), categories, today)
            Breakdown(entries, categories, range, zone, now, inCategory = categoryId != null)
            Heat(heatmap(entries, range, zone, now))
            LButton("Export CSV", {
                val send = Intent(Intent.ACTION_SEND)
                    .setType("text/csv")
                    .putExtra(Intent.EXTRA_SUBJECT, "chronicle-${range.from}-to-${range.to}.csv")
                    .putExtra(Intent.EXTRA_TEXT, toCsv(entries, categories, zone))
                context.startActivity(Intent.createChooser(send, "Export CSV"))
            }, Modifier.fillMaxWidth())
        }
    }
}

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
    val groups = breakdown(entries, by, categories, range, zone, now)
    val total = groups.sumOf { it.ms }.coerceAtLeast(1)
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Where it went", style = Type.heading)
        Choice("Group by", groupings.filter { !inCategory || it.first != "category" }, by) { by = it }
        groups.forEach { group ->
            val color = if (group.categoryId != null) look(group.categoryId, categories).second else Tokens.signal
            GroupRow(by, group, total, color)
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
            Text(group.name, style = Type.body.copy(fontWeight = Type.heading.fontWeight), modifier = Modifier.weight(1f))
            Text(duration(group.ms), style = Type.mono.copy(color = Tokens.text))
            Text("${(share * 100).roundToInt()}%", style = Type.mono)
        }
        Box(Modifier.fillMaxWidth().height(6.dp).background(Tokens.line, Pill)) {
            Box(Modifier.fillMaxWidth(share).height(6.dp).background(color, Pill))
        }
        if (open) {
            group.children.forEach { child ->
                Row(Modifier.padding(start = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(child.name, style = Type.bodySmall.copy(color = Tokens.text), modifier = Modifier.weight(1f))
                    Text(duration(child.ms), style = Type.mono)
                }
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
