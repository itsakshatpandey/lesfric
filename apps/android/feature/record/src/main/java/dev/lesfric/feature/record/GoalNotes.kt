package dev.lesfric.feature.record

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Type

/**
 * The notes taken about a goal and every goal under it, in full and editable here, as in
 * Record. A note about a sub-goal says which one. Starts collapsed, and nothing is fetched
 * until it is opened.
 */
@Composable
fun GoalNotes(repo: RecordRepository, goalId: String, onOpen: (String) -> Unit) {
    var open by remember(goalId) { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Label(
            "${if (open) "▾" else "▸"}  Notes",
            Modifier.fillMaxWidth().clickable { open = !open }.padding(vertical = 8.dp),
        )
        // A note being edited is saved as it leaves the screen.
        if (open) OpenGoalNotes(repo, goalId, onOpen)
    }
}

@Composable
private fun OpenGoalNotes(repo: RecordRepository, goalId: String, onOpen: (String) -> Unit) {
    val revision by repo.revision.collectAsState()
    val notes = load(goalId, revision) { repo.notes() }
    val goals = load(goalId) { repo.goals() }
    val sections = remember(goalId) { mutableStateMapOf<String, Open>() }

    val error = notes.error ?: goals.error
    if (notes.data == null || goals.data == null) {
        Text(error ?: "Loading…", style = Type.bodySmall)
        return
    }
    val all = goals.data.orEmpty()
    val inside = HashSet<String>().apply { add(goalId) }
    var grew = true
    while (grew) {
        grew = false
        all.forEach { g -> if (g.parentGoalId in inside && inside.add(g.id)) grew = true }
    }
    val names = all.associate { it.id to it.name }
    // Sub-notes come with the note they are under, linked or not.
    val mine = textNotesWithBelow(notes.data.orEmpty()) { n -> n.goalIds.any { it in inside } }

    if (mine.isEmpty()) Text("No notes are linked to this goal or its sub-goals. Link one from its menu in Record.", style = Type.bodySmall)
    mine.forEach { (note, depth) ->
        val others = note.goalIds.filter { it != goalId && it in inside }.mapNotNull { names[it] }
        if (others.isNotEmpty()) Text("About " + others.joinToString(", "), style = Type.label)
        androidx.compose.runtime.key(note.id) { SubNoteSection(repo, note, depth, sections, onOpen) }
    }
}
