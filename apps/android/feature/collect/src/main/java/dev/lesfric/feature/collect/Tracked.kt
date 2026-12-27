package dev.lesfric.feature.collect

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card
import java.time.LocalDate

/** What each device's automatic tracking saw, whether or not any of it was approved. */
@Composable
internal fun TrackedTab(day: Day, date: LocalDate) {
    if (day.tracked.all { it.blocks.isEmpty() }) {
        Text("Nothing was tracked.", style = Type.bodySmall)
        return
    }
    DayCalendar(date, day.tracked.map { track ->
        Lane(track.name, track.blocks.map {
            CalendarBlock(it.start, it.end, it.label, if (it.short) BlockKind.Short else BlockKind.Seen)
        })
    })
    var open by remember(date) { mutableStateOf<String?>(null) }
    day.tracked.forEach { track ->
        Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(track.name, style = Type.heading)
            track.blocks.forEach { block ->
                val id = "${track.deviceId} ${block.start}"
                Column(Modifier.fillMaxWidth().clickable { open = if (open == id) null else id }) {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("${clock(block.start)} – ${clock(block.end)}", style = Type.mono)
                        Text(block.label, style = Type.name, modifier = Modifier.weight(1f))
                        Text("${block.focus}%", style = Type.name)
                    }
                    if (block.short) Label("Too short to be a draft")
                    if (open == id) Text(block.apps.joinToString("  ·  ") { "${it.label} ${span(it.seconds)}" }, style = Type.bodySmall)
                }
            }
        }
    }
}
