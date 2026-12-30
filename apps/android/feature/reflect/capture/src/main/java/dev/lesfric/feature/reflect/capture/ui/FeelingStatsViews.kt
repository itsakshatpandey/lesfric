package dev.lesfric.feature.reflect.capture.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.LocalPeopleSlots
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card
import dev.lesfric.feature.reflect.capture.data.FeelingType
import kotlin.math.abs
import kotlin.math.roundToInt

private fun signed(n: Double) = (if (n > 0) "+" else "") + "%.1f".format(n)
private fun share(n: Double) = "${(n * 100).roundToInt()}%"
private fun times(n: Int) = if (n == 1) "once" else "$n times"

/** Fewer than this says more about one day than about a habit. */
private const val ENOUGH = 3

private fun bucketName(from: String, unit: String, today: String) = when (unit) {
    "year" -> from.take(4)
    "month" -> from.take(7)
    "week" -> "Week of " + Dates.short(from, today)
    else -> Dates.short(from, today)
}

/** The highest and lowest of those with enough behind them, if they differ. */
private fun extremes(list: List<Average>): Pair<Average, Average>? {
    val solid = list.filter { it.count >= ENOUGH && it.average != null }.sortedByDescending { it.average }
    val high = solid.firstOrNull() ?: return null
    val low = solid.last()
    return (high to low).takeIf { high.average!! - low.average!! >= 0.5 }
}

@Composable
private fun Panel(title: String, note: String? = null, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(title, style = Type.heading)
        if (note != null) Label(note)
        content()
    }
}

@Composable
private fun Figure(label: String, value: String, note: String?, modifier: Modifier) {
    Column(modifier.card().padding(14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Label(label)
        Text(value, style = Type.heading)
        if (note != null) Text(note, style = Type.bodySmall)
    }
}

/** A column a bucket. Mood rises or falls from the middle; a count stacks the three kinds. */
@Composable
private fun Columns(data: List<Bucket>, unit: String, today: String, mood: Boolean) {
    var active by remember(data) { mutableStateOf<Int?>(null) }
    val most = maxOf(1, data.maxOfOrNull { it.count } ?: 0)
    val at = active?.let(data::getOrNull)
    Label(
        if (at == null) (if (mood) "−4 to +4. Tap a column." else "most: $most")
        else if (at.average == null) "${bucketName(at.from, unit, today)} · nothing logged"
        else if (mood) "${bucketName(at.from, unit, today)} · ${signed(at.average)} (${toneLabel(at.average)}), from ${at.count}"
        else "${bucketName(at.from, unit, today)} · ${at.positive} good, ${at.neutral} neutral, ${at.negative} bad",
    )
    val good = Tokens.good
    val bad = Tokens.bad
    val flat = Tokens.lineStrong
    Canvas(
        Modifier.fillMaxWidth().height(96.dp).pointerInput(data) {
            detectTapGestures { p -> active = (p.x / size.width * data.size).toInt().coerceIn(0, data.lastIndex) }
        },
    ) {
        val step = size.width / maxOf(1, data.size)
        val wide = (step * 0.72f).coerceAtMost(18.dp.toPx())
        if (mood) drawLine(flat, Offset(0f, size.height / 2), Offset(size.width, size.height / 2), 1.dp.toPx())
        data.forEachIndexed { i, b ->
            val x = i * step + (step - wide) / 2
            if (mood) {
                val average = b.average ?: return@forEachIndexed
                val tall = (abs(average) / 4 * size.height / 2).toFloat().coerceAtLeast(2.dp.toPx())
                val top = if (average < 0) size.height / 2 else size.height / 2 - tall
                drawRect(if (average < 0) bad else if (average > 0) good else flat, Offset(x, top), Size(wide, tall))
            } else {
                var bottom = size.height
                listOf(b.negative to bad, b.neutral to flat, b.positive to good).forEach { (n, color) ->
                    val tall = size.height * n / most
                    drawRect(color, Offset(x, bottom - tall), Size(wide, tall))
                    bottom -= tall
                }
            }
        }
    }
    Row {
        Label(data.firstOrNull()?.let { bucketName(it.from, unit, today) }.orEmpty(), Modifier.weight(1f))
        if (data.size > 1) Label(bucketName(data.last().from, unit, today))
    }
}

/** Average mood for each of a few named things, either side of neutral. */
@Composable
private fun MoodRows(rows: List<Average>) {
    rows.forEach { r ->
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(r.label, style = Type.bodySmall, modifier = Modifier.width(96.dp))
            val good = Tokens.good
            val bad = Tokens.bad
            val track = Tokens.raised
            Canvas(Modifier.weight(1f).height(8.dp)) {
                drawRect(track)
                val average = r.average ?: return@Canvas
                val wide = (abs(average) / 4 * size.width / 2).toFloat()
                drawRect(if (average < 0) bad else good, Offset(if (average < 0) size.width / 2 - wide else size.width / 2, 0f), Size(wide, size.height))
            }
            Text(r.average?.let(::signed) ?: "–", style = Type.mono, modifier = Modifier.width(38.dp))
            Text("${r.count}", style = Type.label, modifier = Modifier.width(28.dp))
        }
    }
}

/** Every pattern in the feelings of one period. */
@Composable
internal fun FeelingPatterns(
    stats: FeelingStats,
    types: Map<String, FeelingType>,
    today: String,
    /** Whether there is a period before to compare with. */
    compare: Boolean,
    selected: String?,
    onSelect: (String?) -> Unit,
) {
    fun name(id: String) = types[id]?.name ?: "Feeling"
    val average = stats.average
    val previous = stats.previousAverage
    val notes = buildList {
        val top = stats.types.firstOrNull()
        if (top != null && stats.total >= ENOUGH) add("${name(top.id)} is what you felt most: ${share(top.share)} of everything.")
        if (compare && average != null && previous != null && stats.previousTotal >= ENOUGH) {
            val change = average - previous
            if (abs(change) >= 0.5) add("Your mood is ${if (change > 0) "up" else "down"} ${"%.1f".format(abs(change))} on the period before.")
            val rose = stats.types.maxByOrNull { it.count - it.previous }
            if (rose != null && rose.count - rose.previous >= ENOUGH) add("${name(rose.id)} came up more: ${times(rose.count)}, against ${rose.previous} before.")
        }
        extremes(stats.weekdays)?.let { (high, low) ->
            add("${high.label} tends to be your best weekday (${signed(high.average!!)}) and ${low.label} your hardest (${signed(low.average!!)}).")
        }
        extremes(stats.times)?.let { (high, low) -> add("You feel best between ${high.label} and worst between ${low.label} (hours of the day).") }
        stats.recovery?.let { (lows, part) ->
            add("After a bad feeling, the next one (within a day) was good ${share(part)} of the time, out of $lows.")
        }
    }

    val figures = listOf(
        Triple(
            "Average mood", average?.let(::signed) ?: "–",
            average?.let { toneLabel(it) + if (compare && previous != null) " · was ${signed(previous)}" else "" },
        ),
        Triple("Feelings logged", "${stats.total}", if (compare) "${stats.previousTotal} the period before" else null),
        Triple("Days with a feeling", "${stats.daysLogged} / ${stats.days}", "${"%.1f".format(stats.perDay)} on each of them"),
        Triple("Good · neutral · bad", share(stats.positive), "${share(stats.neutral)} neutral · ${share(stats.negative)} bad"),
        Triple("Ups and downs", stats.swing?.let { "%.1f".format(it) } ?: "–", "typical distance from average"),
        Triple("Longest run", "${stats.streak} ${if (stats.streak == 1) "day" else "days"}", "logged in a row"),
    )
    figures.chunked(2).forEach { pair ->
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            pair.forEach { (label, value, note) -> Figure(label, value, note, Modifier.weight(1f)) }
        }
    }

    if (notes.isNotEmpty()) Panel("What stands out") {
        notes.forEach { Text("·  $it", style = Type.body) }
        val best = stats.best
        val worst = stats.worst
        if (best != null && worst != null) Text(
            "·  Best day: ${Dates.short(best.first, today)} (${signed(best.second)}). Hardest: ${Dates.short(worst.first, today)} (${signed(worst.second)}).",
            style = Type.body,
        )
    }
    Panel("Mood by ${stats.unit}") { Columns(stats.buckets, stats.unit, today, mood = true) }
    Panel("Feelings per ${stats.unit}") { Columns(stats.buckets, stats.unit, today, mood = false) }

    Panel("Each feeling", "Tap one to narrow the list below.") {
        val most = stats.types.firstOrNull()?.count ?: 1
        stats.types.forEach { t ->
            val type = types[t.id]
            Column(
                Modifier.fillMaxWidth().background(if (t.id == selected) Tokens.raised else Tokens.surface, androidx.compose.foundation.shape.RoundedCornerShape(12.dp))
                    .clickable { onSelect(t.id.takeIf { it != selected }) }.padding(8.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    type?.let { Dot(it.color, 10.dp) }
                    Text("${name(t.id)}  ${type?.let { toneNumber(it.tone) }.orEmpty()}", style = Type.body, modifier = Modifier.weight(1f))
                    Text("${t.count} · ${share(t.share)}" + if (compare) " · before ${t.previous}" else "", style = Type.mono)
                }
                Box(Modifier.fillMaxWidth(t.count.toFloat() / most).height(3.dp).background(type?.let { colorOf(it.color) } ?: Tokens.signal, Pill))
                Label(
                    listOfNotNull(
                        t.everyDays?.let { if (it <= 1) "daily" else "every ${it.roundToInt()} days" },
                        t.weekday?.let { "usually $it" },
                        t.time,
                        "last ${Dates.short(t.last, today)}",
                    ).joinToString(" · "),
                )
            }
        }
    }

    Panel("Mood by weekday", "The small number is how many.") { MoodRows(stats.weekdays) }
    Panel("Mood by time of day") {
        MoodRows(stats.times)
        if (stats.untimed > 0) Label("Leaves out ${stats.untimed} feelings imported from notes that had a date but no time.")
    }
    Panel("When you log them", "Darker means more.") {
        val busiest = maxOf(1, stats.heat.maxOf { it.max() })
        stats.heat.forEachIndexed { d, row ->
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                Label(statWeekdays[d], Modifier.width(36.dp))
                row.forEach { count ->
                    Box(
                        Modifier.weight(1f).height(20.dp).background(
                            if (count == 0) Tokens.raised else Tokens.signal.copy(alpha = 0.15f + 0.85f * count / busiest),
                            androidx.compose.foundation.shape.RoundedCornerShape(5.dp),
                        ),
                    )
                }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            Box(Modifier.width(36.dp))
            timeBlocks.forEach { Label(it.take(2), Modifier.weight(1f)) }
        }
    }
    Panel("Part of the day, and what it was about") {
        MoodRows(stats.moments)
        Box(Modifier.fillMaxWidth().height(1.dp).background(Tokens.line))
        MoodRows(stats.about)
    }
    Panel("Who they were about") {
        if (stats.people.isEmpty()) Text("No feelings about anyone in this period.", style = Type.bodySmall)
        stats.people.take(10).forEach { p ->
            Column {
                LocalPeopleSlots.current?.Names("Person", listOf(p.id))
                Label("mostly ${name(p.top)} · ${times(p.count)} · ${signed(p.average)}")
            }
        }
    }
    Panel("What follows what", "On the same day.") {
        if (stats.follows.isEmpty()) Text("No pair of feelings has repeated yet.", style = Type.bodySmall)
        stats.follows.forEach { Text("${name(it.from)} → ${name(it.to)}  ·  ${times(it.count)}", style = Type.body) }
    }
}
