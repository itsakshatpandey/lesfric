package dev.lesfric.feature.reflect.commit.ui

import java.time.ZoneId
import androidx.compose.runtime.mutableIntStateOf
import dev.lesfric.core.ui.PeriodPicker
import dev.lesfric.core.network.Period
import dev.lesfric.core.network.Dates
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Shape
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.feature.reflect.commit.data.CommitRepository
import dev.lesfric.feature.reflect.commit.data.TimeStatsSource

private val palette = listOf(Color(0xFF338CED), Color(0xFFE76624), Color(0xFF00A888), Color(0xFFD28E05), Color(0xFFE24D8B))

private fun hours(minutes: Int) = when {
    minutes < 60 -> "${minutes}m"
    minutes % 60 == 0 -> "${minutes / 60}h"
    else -> "${minutes / 60}h ${minutes % 60}m"
}

@Composable
internal fun TimePanels(repo: CommitRepository, source: TimeStatsSource, goalId: String) {
    var unit by remember { mutableStateOf("week") }
    var offset by remember { mutableIntStateOf(0) }
    val period = Period(unit, offset)
    val range = period.api
    Label("Time spent")
    if (source.available) {
        val today = Dates.today(ZoneId.systemDefault().id)
        PeriodPicker(listOf("week", "month", "year", "all time"), unit, period.label(today), offset < 0, { unit = it; offset = 0 }, if (period.steps) { step -> offset += step } else null)
        val series = load(repo, Triple(goalId, range, offset)) { source.series(goalId, range, offset) }.data.orEmpty()
        if (series.size >= 2) {
            val max = series.maxOf { it.minutes }.coerceAtLeast(1)
            Text("peak ${hours(max)}", style = Type.label)
            Canvas(Modifier.fillMaxWidth().height(140.dp).padding(vertical = 4.dp)) {
                for (i in 0..2) drawLine(Tokens.line, Offset(0f, size.height * i / 2), Offset(size.width, size.height * i / 2))
                val path = Path()
                series.forEachIndexed { i, p ->
                    val x = size.width * i / (series.size - 1)
                    val y = size.height * (1 - p.minutes.toFloat() / max)
                    if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
                }
                drawPath(path, Tokens.signal, style = Stroke(2.dp.toPx(), cap = StrokeCap.Round))
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(series.first().label, style = Type.label)
                Text(series.last().label, style = Type.label)
            }
        } else {
            Empty("No time logged in this range.")
        }
    } else {
        Empty("Time tracking comes with Chronicle. Your hours will chart here.")
    }
    Label("Where it went", Modifier.padding(top = 12.dp))
    if (source.available) {
        val slices = load(repo, listOf(goalId, range, offset, "slices")) { source.breakdown(goalId, range, offset) }.data.orEmpty()
            .sortedByDescending { it.minutes }
            .let { all -> if (all.size <= 5) all else all.take(4) + all.drop(4).let { rest -> rest.first().copy(name = "Other", minutes = rest.sumOf { it.minutes }) } }
        val total = slices.sumOf { it.minutes }
        if (total > 0) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                Box(contentAlignment = Alignment.Center) {
                    Canvas(Modifier.size(132.dp)) {
                        val w = 16.dp.toPx()
                        var start = -90f
                        slices.forEachIndexed { i, s ->
                            val sweep = 360f * s.minutes / total
                            drawArc(palette[i], start + 0.75f, (sweep - 1.5f).coerceAtLeast(0.5f), false, Offset(w / 2, w / 2), Size(size.width - w, size.height - w), style = Stroke(w))
                            start += sweep
                        }
                    }
                    Text(hours(total), style = Type.heading)
                }
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    slices.forEachIndexed { i, s ->
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Box(Modifier.size(9.dp).background(palette[i], Shape))
                            Text("${s.name}  ${hours(s.minutes)}", style = Type.bodySmall)
                        }
                    }
                }
            }
        } else {
            Empty("No time logged in this range.")
        }
    } else {
        Empty("The split between sub-goals and tasks will show up here.")
    }
}

@Composable
private fun Empty(text: String) {
    Box(Modifier.fillMaxWidth().height(96.dp).border(1.dp, Tokens.line, Shape).padding(20.dp), contentAlignment = Alignment.Center) {
        Text(text, style = Type.bodySmall)
    }
}
