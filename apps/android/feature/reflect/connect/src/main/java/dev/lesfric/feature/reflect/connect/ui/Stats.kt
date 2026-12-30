package dev.lesfric.feature.reflect.connect.ui

import androidx.compose.runtime.CompositionLocalProvider
import dev.lesfric.core.ui.LocalFixedWeek
import dev.lesfric.core.ui.LocalWeekGraphs
import dev.lesfric.core.ui.pageScroll
import dev.lesfric.core.network.weekPeriod
import java.time.ZoneId
import androidx.compose.runtime.mutableIntStateOf
import dev.lesfric.core.ui.PeriodPicker
import dev.lesfric.core.network.Period
import dev.lesfric.core.network.RECENT
import dev.lesfric.core.network.Dates
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Segmented
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card
import dev.lesfric.feature.reflect.connect.data.ConnectRepository
import dev.lesfric.feature.reflect.connect.data.Stats
import dev.lesfric.feature.reflect.connect.domain.minutesLabel
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

private val categoryColors = mapOf(
    "slate" to Color(0xFF7C8591),
    "blue" to Color(0xFF6F8FB5),
    "teal" to Color(0xFF5F9E9A),
    "green" to Color(0xFF7F9F74),
    "amber" to Color(0xFFC3A15C),
    "orange" to Color(0xFFC9855F),
    "rose" to Color(0xFFBF7A8A),
    "violet" to Color(0xFF9283B5),
)

private fun signed(value: Double) = (if (value > 0) "+" else "") + String.format(Locale.US, "%.1f", value)

@Composable
internal fun StatsView(repo: ConnectRepository, onOpen: (String) -> Unit) {
    // Which day it is where the phone is: the server works in the account's own timezone.
    val today = Dates.today(ZoneId.systemDefault().id)
    val week = LocalFixedWeek.current
    var unit by rememberSaveable { mutableStateOf("week") }
    var offset by rememberSaveable { mutableIntStateOf(week?.let { weekPeriod(it, today).offset } ?: 0) }
    val period = Period(unit, offset)
    val stats = load(repo, "stats-${period.api}-$offset") { repo.stats(period.api, offset) }
    Column(
        Modifier.pageScroll().then(if (week == null) Modifier.padding(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 40.dp) else Modifier),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        PeriodPicker(listOf(RECENT, "week", "month", "year", "all time"), unit, period.label(today), offset < 0, { unit = it; offset = 0 }, if (period.steps) { step -> offset += step } else null)
        stats.error?.let {
            ErrorNote(it)
            LButton("Try again", stats.retry)
        }
        if (unit == "week") period.span(today)?.let { LocalWeekGraphs.current?.People(it.from) }
        stats.data?.let { Cards(it, period, onOpen) }
    }
}

@Composable
private fun StatCard(title: String, hint: String, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().card().padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(title, style = Type.heading)
        Text(hint, style = Type.bodySmall)
        content()
    }
}

@Composable
private fun Bar(name: String, value: String, fraction: Float, detail: String? = null, onClick: () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            LButton(name, onClick, Modifier.weight(1f, fill = false))
            Box(Modifier.weight(1f))
            Text(value, style = Type.mono.copy(color = Tokens.text))
        }
        Box(Modifier.fillMaxWidth().height(10.dp).clip(Pill).background(Tokens.raised)) {
            Box(Modifier.fillMaxWidth(fraction.coerceIn(0f, 1f)).height(10.dp).background(Tokens.signal, Pill))
        }
        if (detail != null) Text(detail, style = Type.label)
    }
}

@Composable
private fun Cards(stats: Stats, period: Period, onOpen: (String) -> Unit) {
    val hint = when {
        period.steps -> "Time together, compared with the ${period.unit} before"
        period.unit == RECENT -> "Time together, since 1 December 2026"
        else -> "Time together, over everything you have recorded"
    }
    StatCard("Your people", hint) {
        if (stats.people.isEmpty()) Text("No timed interactions in this period.", style = Type.bodySmall)
        val most = stats.people.maxOfOrNull { it.minutes } ?: 0.0
        stats.people.forEach { p ->
            val change = p.minutes - p.previousMinutes
            val compared = when {
                !period.steps -> null
                p.previousMinutes == 0.0 -> "new this period"
                abs(change) < 1 -> "same as before"
                change > 0 -> "↑ ${minutesLabel(change)} more"
                else -> "↓ ${minutesLabel(-change)} less"
            }
            Bar(p.name, minutesLabel(p.minutes), if (most > 0) (p.minutes / most).toFloat() else 0f, compared) { onOpen(p.id) }
        }
    }
    StatCard("Drifting", "People it has been more than twice your usual gap since you saw") {
        var range by rememberSaveable { mutableStateOf("After December 2026") }
        Segmented(listOf("After December 2026", "Past year"), range, { range = it })
        val list = if (range == "Past year") stats.drifting else stats.driftingRecent
        if (list.isEmpty()) Text("Nobody right now.", style = Type.bodySmall)
        Column(Modifier.heightIn(max = 320.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            list.forEach { p ->
                Person(p.name, "${p.daysSince} days · usually every ${p.usualGapDays.roundToInt().coerceAtLeast(1)}") { onOpen(p.id) }
            }
        }
    }
    StatCard("On your mind, not in your week", "People you wrote about but interacted with once or not at all") {
        if (stats.onYourMind.isEmpty()) Text("Nobody in this period.", style = Type.bodySmall)
        stats.onYourMind.forEach { p ->
            val wrote = listOfNotNull(
                "${p.thoughts} ${if (p.thoughts == 1) "thought" else "thoughts"}".takeIf { p.thoughts > 0 },
                "${p.feelings} ${if (p.feelings == 1) "feeling" else "feelings"}".takeIf { p.feelings > 0 },
            ).joinToString(" · ")
            Person(p.name, wrote) { onOpen(p.id) }
        }
    }
    val t = stats.together
    StatCard("Alone vs together", "How much of your tracked time had someone in it") {
        if (t.trackedMinutes <= 0) {
            Text("Nothing tracked in this period.", style = Type.bodySmall)
        } else {
            val share = (t.togetherMinutes / t.trackedMinutes).toFloat()
            Text("${(share * 100).roundToInt()}% with people", style = Type.title.copy(fontSize = Type.title.fontSize * 0.75f))
            Box(Modifier.fillMaxWidth().height(14.dp).clip(Pill).background(Tokens.raised)) {
                Box(Modifier.fillMaxWidth(share.coerceIn(0f, 1f)).height(14.dp).background(Tokens.signal, Pill))
            }
            Text("${minutesLabel(t.togetherMinutes)} together · ${minutesLabel(t.trackedMinutes - t.togetherMinutes)} alone", style = Type.label)
            MoodLine("Mood on days with over 1h with people", t.moodWithPeople)
            MoodLine("Mood on days with 1h or less", t.moodAlone)
        }
    }
    StatCard("Who for what", "Time with each person, by the category it was tracked under") {
        val data = stats.whoForWhat
        if (data.people.isEmpty()) Text("Add people to your time entries and this fills in.", style = Type.bodySmall)
        data.people.forEach { p ->
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(p.name, style = Type.body.copy(fontWeight = Type.strong))
                p.minutes.forEachIndexed { i, minutes ->
                    val category = data.categories.getOrNull(i)
                    if (minutes > 0 && category != null) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Box(Modifier.size(10.dp).background(categoryColors[category.color] ?: Color(0xFFC4C7CC), CircleShape))
                            Text(category.name, style = Type.bodySmall, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(minutesLabel(minutes), style = Type.mono.copy(color = Tokens.text))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Person(name: String, detail: String, onClick: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        LButton(name, onClick)
        Text(detail, style = Type.label, modifier = Modifier.weight(1f))
    }
}

@Composable
private fun MoodLine(label: String, mood: Stats.DayMood) {
    Row(Modifier.fillMaxWidth().padding(top = 2.dp)) {
        Text(label, style = Type.bodySmall, modifier = Modifier.weight(1f))
        Text(mood.average?.let { "${signed(it)} · ${mood.days}d" } ?: "no feelings logged", style = Type.label)
    }
}

/** The people statistics of the week starting on [week], inside the week review. */
@Composable
fun WeekPeopleStats(repo: ConnectRepository, week: String, onOpen: (String) -> Unit) {
    CompositionLocalProvider(LocalFixedWeek provides week) { StatsView(repo, onOpen) }
}
