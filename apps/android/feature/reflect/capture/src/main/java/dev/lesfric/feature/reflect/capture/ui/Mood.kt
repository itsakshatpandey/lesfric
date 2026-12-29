package dev.lesfric.feature.reflect.capture.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card
import dev.lesfric.feature.reflect.capture.data.FeelingType
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/** Average tone per day, from Bad to Great. A day with no feelings breaks the line. */
@Composable
internal fun MoodCard(felt: List<Pair<String, Int>>, from: String, to: String) {
    val start = LocalDate.parse(from)
    val span = maxOf(1, ChronoUnit.DAYS.between(start, LocalDate.parse(to)).toInt())
    // Days since the start, each with its average, oldest first.
    val points = felt.groupBy({ ChronoUnit.DAYS.between(start, LocalDate.parse(it.first)).toInt() }, { it.second })
        .map { (day, tones) -> day to tones.average().toFloat() }
        .sortedBy { it.first }

    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Mood over time", style = Type.heading)
        if (points.isEmpty()) {
            Text("Log a feeling and your mood shows up here.", style = Type.bodySmall)
            return@Column
        }
        val drawn = remember(from) { Animatable(0f) }
        LaunchedEffect(from) { drawn.animateTo(1f, tween(900)) }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Column(Modifier.height(160.dp), verticalArrangement = Arrangement.SpaceBetween) {
                listOf("Great", "Neutral", "Bad").forEach { Label(it) }
            }
            val line = Tokens.line
            val ink = Tokens.signal
            val summary = "Average mood per day. Overall ${toneLabel(felt.map { it.second }.average())}."
            Canvas(Modifier.weight(1f).height(160.dp).semantics { contentDescription = summary }) {
                val pad = 8.dp.toPx()
                fun at(point: Pair<Int, Float>) = Offset(
                    pad + point.first.toFloat() / span * (size.width - 2 * pad),
                    pad + (4 - point.second) / 8 * (size.height - 2 * pad),
                )
                listOf(4f, 0f, -4f).forEach {
                    val y = at(0 to it).y
                    drawLine(line, Offset(0f, y), Offset(size.width, y), 1.dp.toPx())
                }
                val shown = points.filter { it.first <= span * drawn.value + 0.5f }
                shown.zipWithNext().filter { (a, b) -> b.first - a.first == 1 }.forEach { (a, b) ->
                    drawLine(ink, at(a), at(b), 2.dp.toPx(), StrokeCap.Round)
                }
                val radius = if (span > 90) 2.5.dp.toPx() else 4.dp.toPx()
                shown.forEach { drawCircle(ink, radius, at(it)) }
            }
        }
        Row {
            Label(Dates.short(from, to), Modifier.weight(1f))
            Label(Dates.short(to, Dates.today(java.time.ZoneId.systemDefault().id)))
        }
    }
}

/** How often each feeling came up. Tapping one shows only those. */
@Composable
internal fun MostFelt(felt: List<FeelingType>, chosen: String?, choose: (String?) -> Unit) {
    if (felt.isEmpty()) return
    val counts = felt.groupBy { it.id }.values.sortedByDescending { it.size }
    val most = counts.first().size
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Most felt", style = Type.heading)
        counts.forEach { same ->
            val type = same.first()
            val on = type.id == chosen
            Column(
                Modifier.fillMaxWidth().clickable { choose(if (on) null else type.id) }.padding(vertical = 4.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Row {
                    Text(if (on) "${type.name}  ✓" else type.name, style = Type.name, modifier = Modifier.weight(1f))
                    Text("${same.size}", style = Type.name)
                }
                Box(Modifier.fillMaxWidth().height(7.dp).background(Tokens.raised, Pill)) {
                    Box(Modifier.fillMaxWidth(same.size.toFloat() / most).fillMaxHeight().background(colorOf(type.color), Pill))
                }
            }
        }
    }
}
