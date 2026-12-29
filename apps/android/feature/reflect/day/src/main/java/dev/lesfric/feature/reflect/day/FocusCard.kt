package dev.lesfric.feature.reflect.day

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import kotlin.math.roundToInt

// Keep in step with the web's focus.ts.

internal class Sum {
    var measured = 0L
    var distracted = 0.0

    fun add(ms: Long, focus: Int) {
        measured += ms
        distracted += ms * (1 - focus / 100.0)
    }

    val focus: Int? get() = if (measured == 0L) null else ((measured - distracted) / measured * 100).roundToInt()
}

internal class FocusStats(
    val total: Sum,
    val tracked: Long,
    val days: List<Sum>,
    val hours: List<Sum>,
    /** Category id, or "" for none. Least focused first. */
    val categories: List<Pair<String, Sum>>,
)

/** Everything the focus figures show over [from] to [to]. Only entries whose focus was measured count. */
internal fun focusStats(entries: List<Entry>, from: String, to: String, zone: ZoneId, now: Long): FocusStats {
    val first = LocalDate.parse(from)
    val count = ChronoUnit.DAYS.between(first, LocalDate.parse(to)).toInt() + 1
    val days = List(count) { Sum() }
    val hours = List(24) { Sum() }
    val categories = mutableMapOf<String, Sum>()
    val total = Sum()
    var tracked = 0L
    for (e in entries.flatMap { it.shares() }) {
        var at = Instant.parse(e.start).toEpochMilli()
        val end = e.end?.let { Instant.parse(it).toEpochMilli() } ?: now
        // One hour of the clock at a time.
        while (at < end) {
            val local = Instant.ofEpochMilli(at).atZone(zone)
            val next = local.truncatedTo(ChronoUnit.HOURS).plusHours(1).toInstant().toEpochMilli()
            val ms = ((minOf(end, next) - at) * e.weight).toLong()
            val day = ChronoUnit.DAYS.between(first, local.toLocalDate()).toInt()
            if (day in 0 until count) {
                tracked += ms
                e.focus?.let {
                    total.add(ms, it)
                    days[day].add(ms, it)
                    hours[local.hour].add(ms, it)
                    categories.getOrPut(e.categoryId.orEmpty()) { Sum() }.add(ms, it)
                }
            }
            at = minOf(end, next)
        }
    }
    return FocusStats(total, tracked, days, hours, categories.toList().sortedBy { it.second.focus ?: 0 })
}

private fun text(ms: Double) = hoursText((ms / 60_000).roundToInt())

/** Focus over a range of dates. Shows nothing until some was measured. */
@Composable
internal fun FocusCard(all: List<Entry>, named: List<Named>, from: String, to: String, zone: ZoneId) {
    // Leisure isn't work to be focused on, so it stays out of the figure.
    val leisure = remember(named) { named.filter { it.leisure }.map { it.id }.toSet() }
    val entries = remember(all, leisure) { all.flatMap { it.shares() }.filterNot { it.categoryId in leisure } }
    val categories = remember(named) { named.associate { it.id to it.name } }
    val stats = remember(entries, from, to) { focusStats(entries, from, to, zone, System.currentTimeMillis()) }
    val focus = stats.total.focus ?: return
    // An hour with a few minutes in it says little about that time of day.
    val best = stats.hours.withIndex().filter { it.value.measured >= 20 * 60_000 }.maxByOrNull { it.value.focus ?: 0 }

    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Focus", style = Type.heading)
        Label("Measured on ${text(stats.total.measured.toDouble())} of ${text(stats.tracked.toDouble())}")
        Text("$focus%", style = Type.title)
        Text(
            "${text(stats.total.measured - stats.total.distracted)} focused · ${text(stats.total.distracted)} distracted" +
                (best?.let { " · best hour %02d:00, %d%%".format(it.index, it.value.focus) } ?: ""),
            style = Type.bodySmall,
        )
        if (stats.days.count { it.focus != null } > 1) Columns("By day", stats.days.map { it.focus })
        Columns("By hour of the day", stats.hours.map { it.focus })
        stats.categories.forEach { (id, sum) ->
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(categories[id] ?: "No category", style = Type.body, modifier = Modifier.weight(1f))
                Text("${text(sum.distracted)} distracted", style = Type.label)
                Text("${sum.focus}%", style = Type.mono)
            }
        }
    }
}

@Composable
private fun Columns(title: String, values: List<Int?>) {
    val summary = "$title: focus from ${values.filterNotNull().minOrNull()}% to ${values.filterNotNull().maxOrNull()}%"
    Label(title)
    Row(
        Modifier.fillMaxWidth().height(64.dp).semantics { contentDescription = summary },
        horizontalArrangement = Arrangement.spacedBy(2.dp),
        verticalAlignment = Alignment.Bottom,
    ) {
        values.forEach { value ->
            Box(Modifier.weight(1f).fillMaxHeight().background(Tokens.raised, Pill), contentAlignment = Alignment.BottomCenter) {
                if (value != null) Box(Modifier.fillMaxWidth().fillMaxHeight(value / 100f).background(Tokens.signal, Pill))
            }
        }
    }
}
