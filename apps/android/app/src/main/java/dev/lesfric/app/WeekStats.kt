package dev.lesfric.app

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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.network.FIRST_DATE
import dev.lesfric.core.network.GoalReport
import dev.lesfric.core.network.Period
import dev.lesfric.core.network.Stats
import dev.lesfric.core.network.StatsApi
import dev.lesfric.core.network.api
import dev.lesfric.core.network.keepShowing
import dev.lesfric.core.network.weekPeriod
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.PeriodPicker
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Tabs
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card

private fun time(minutes: Int) = when {
    minutes < 60 -> "${minutes}m"
    minutes % 60 == 0 -> "${minutes / 60}h"
    else -> "${minutes / 60}h ${minutes % 60}m"
}

/** Goal statistics for a period, or for one week when [week] (its Monday) is given. */
@Composable
internal fun GoalStats(stats: StatsApi, timezone: String, version: Int, week: String? = null) {
    val today = Dates.today(timezone)
    var unit by rememberSaveable { mutableStateOf("week") }
    var offset by rememberSaveable { mutableIntStateOf(week?.let { weekPeriod(it, today).offset } ?: 0) }
    val period = Period(unit, offset)
    var report by remember(unit, offset) { mutableStateOf<GoalReport?>(null) }
    var error by remember(unit, offset) { mutableStateOf<String?>(null) }
    LaunchedEffect(unit, offset, version) {
        val span = period.span(today)
        val before = period.previous(today)
        keepShowing(
            { api { stats.goals(span?.from ?: FIRST_DATE, span?.to ?: today, before?.from, before?.to) } },
            { report = it },
            { error = it },
        )
    }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (week == null) PeriodPicker(listOf("week", "month", "year", "all time"), unit, period.label(today), offset < 0, { unit = it; offset = 0 }, if (period.steps) { step -> offset += step } else null)
        ErrorNote(error)
        val data = report
        if (data == null) {
            if (error == null) Text("Working it out…", style = Type.bodySmall)
            return@Column
        }
        val by = data.previousFocusedMinutes?.let { data.focusedMinutes - it }
        val change = when {
            by == null -> "focused time on goals"
            by == 0 -> "the same as before"
            else -> "${time(kotlin.math.abs(by))} ${if (by > 0) "more" else "less"} than before"
        }
        listOf(
            time(data.focusedMinutes) to change,
            (data.share?.let { "$it%" } ?: "–") to "of your tracked time",
            "${data.daysWorked}" to "days with goal time, of ${data.days}",
            "${data.tasksDone}" to "tasks finished",
        ).chunked(2).forEach { pair ->
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                pair.forEach { (value, about) ->
                    Column(Modifier.weight(1f).card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(value, style = Type.title.copy(fontSize = Type.heading.fontSize * 1.4f, lineHeight = Type.heading.lineHeight * 1.4f), maxLines = 1)
                        Text(about, style = Type.label)
                    }
                }
            }
        }
        // Over everything, the months before the first one worked in say nothing.
        val bars = if (unit == "all time") data.series.dropWhile { it.minutes == 0 } else data.series
        if (data.focusedMinutes > 0 && bars.isNotEmpty()) Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val most = bars.maxOf { it.minutes }.coerceAtLeast(1)
            Row(Modifier.fillMaxWidth().height(100.dp), horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.Bottom) {
                bars.forEach {
                    Box(Modifier.weight(1f).fillMaxHeight((it.minutes / most.toFloat()).coerceAtLeast(0.02f)).background(Tokens.signal, Pill))
                }
            }
            Row {
                Text(bars.first().label, style = Type.label, modifier = Modifier.weight(1f))
                Text(bars.last().label, style = Type.label)
            }
        }
        data.panels.forEach { panel -> key(panel.id) { PanelCard(panel, false, null, share = true) } }
    }
}

private val topics = linkedMapOf(
    "overview" to "reflect", "time" to "chronicle", "focus" to "focus", "feelings" to "capture",
    "people" to "connect", "ranking" to "ranking", "goals" to "commit", "notes" to "record",
)

/** The patterns narrowed to the week starting on [week]. Only panels with something in them are shown. */
@Composable
internal fun WeekPatterns(stats: StatsApi, week: String, version: Int, onPerson: (String) -> Unit) {
    var topic by rememberSaveable { mutableStateOf("overview") }
    val section = topics.getValue(topic)
    var shown by remember(section, week) { mutableStateOf<Stats?>(null) }
    var error by remember(section, week) { mutableStateOf<String?>(null) }
    LaunchedEffect(section, week, version) {
        // A week has seven days at most, so two of them are already worth showing.
        keepShowing({ api { stats.section(section, "week", 2, 0, Dates.addDays(week, 6)) } }, { shown = it }, { error = it })
    }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Tabs(topics.keys.toList(), topic, { topic = it })
        Text("From this week alone, so read them as notes rather than habits.", style = Type.bodySmall)
        ErrorNote(error)
        val panels = shown?.panels?.filter { it.rows.isNotEmpty() }
        if (panels == null && error == null) Text("Working it out…", style = Type.bodySmall)
        if (panels?.isEmpty() == true) Text("Nothing stood out here this week.", style = Type.bodySmall)
        panels?.forEach { panel -> key(panel.id) { PanelCard(panel, false, onPerson) } }
    }
}
