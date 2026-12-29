package dev.lesfric.feature.reflect.commit.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import dev.lesfric.feature.reflect.commit.data.TimeNote
import dev.lesfric.feature.reflect.commit.domain.hours

/** What was written on time spent, by task id. */
internal val LocalTaskNotes = compositionLocalOf<Map<String, List<TimeNote>>> { emptyMap() }

internal fun byTask(notes: List<TimeNote>): Map<String, List<TimeNote>> =
    notes.flatMap { note -> note.tasks.map { it.id to note } }.groupBy({ it.first }, { it.second })

@Composable
internal fun NoteCard(note: TimeNote, today: String, named: Boolean) {
    Column(Modifier.fillMaxWidth().card().padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        val on = if (named) note.tasks.joinToString("") { " · ${it.name} (${it.goalName})" } else ""
        val title = note.title?.let { " · $it" }.orEmpty()
        Text("${Dates.short(note.date, today)} · ${note.minutes?.let(::hours) ?: "running"}$on$title", style = Type.label)
        Text(note.description, style = Type.bodySmall)
    }
}

/** Everything written on time spent on the goal's tasks, sub-goals included. */
@Composable
internal fun TimeNotesSection(notes: List<TimeNote>, today: String) {
    if (notes.isEmpty()) return
    var open by remember { mutableStateOf(true) }
    var shown by remember { mutableIntStateOf(10) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Label("${if (open) "▾" else "▸"}  Time notes (${notes.size})", Modifier.fillMaxWidth().clickable { open = !open }.padding(vertical = 8.dp))
        if (open) {
            notes.take(shown).forEach { NoteCard(it, today, named = true) }
            if (notes.size > shown) LButton("Show older", { shown += 30 }, variant = Variant.Ghost)
        }
    }
}
