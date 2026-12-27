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
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Segmented
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card
import java.time.LocalDate

/** What each device's automatic tracking saw, whether or not any of it was approved. */
@Composable
internal fun TrackedTab(day: Day, date: LocalDate) {
    val tracks = day.tracked.filter { it.blocks.isNotEmpty() }
    if (tracks.isEmpty()) {
        Text("Nothing was tracked.", style = Type.bodySmall)
        return
    }
    // One thing at a time, so that nothing on the screen is there twice.
    var view by rememberSaveable { mutableStateOf("calendar") }
    Segmented(listOf("calendar", "list"), view, { view = it })
    if (view == "calendar") {
        // Stretches of seconds would only pile up on each other; the list has them.
        DayCalendar(date, tracks.map { track ->
            Lane(track.name, track.blocks.filterNot { it.short }.map {
                CalendarBlock(it.start, it.end, it.label, BlockKind.Seen)
            })
        })
        return
    }
    var open by remember(date) { mutableStateOf<String?>(null) }
    tracks.forEach { track ->
        val (short, long) = track.blocks.partition { it.short }
        Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Text(track.name, style = Type.heading)
            long.forEach { block ->
                val id = "${track.deviceId} ${block.start}"
                Column(Modifier.fillMaxWidth().clickable { open = if (open == id) null else id }, verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(block.label, style = Type.name, modifier = Modifier.weight(1f))
                        Text("${block.focus}%", style = Type.name)
                    }
                    Label("${clock(block.start)} – ${clock(block.end)} · ${span((block.end - block.start) / 1000)}")
                    if (open == id) Text(block.apps.joinToString("\n") { "${it.label} ${span(it.seconds)}" }, style = Type.bodySmall)
                }
            }
            if (short.isNotEmpty()) {
                Label("${short.size} too short to be a draft, ${span(short.sumOf { it.end - it.start } / 1000)} in all")
            }
        }
    }
}
