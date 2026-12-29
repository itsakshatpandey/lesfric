package dev.lesfric.feature.record

import android.content.Context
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Type

/**
 * The notes taken about a goal and every goal under it, in full and editable here, as in
 * Record. A note about a sub-goal says which one.
 */
@Composable
fun GoalNotes(repo: RecordRepository, goalId: String, onOpen: (String) -> Unit) {
    val revision by repo.revision.collectAsState()
    val notes = load(goalId, revision) { repo.notes() }
    val goals = load(goalId) { repo.goals() }
    val sections = remember(goalId) { mutableStateMapOf<String, Open>() }

    val all = goals.data.orEmpty()
    val inside = HashSet<String>().apply { add(goalId) }
    var grew = true
    while (grew) {
        grew = false
        all.forEach { g -> if (g.parentGoalId in inside && inside.add(g.id)) grew = true }
    }
    val names = all.associate { it.id to it.name }
    val mine = notes.data.orEmpty().filter { n -> !n.isFolder && n.goalIds.any { it in inside } }.sortedBy { it.order }

    // Remembered on this phone, for all goals.
    val context = LocalContext.current
    val prefs = remember(context) { context.getSharedPreferences("goal-notes", Context.MODE_PRIVATE) }
    var open by remember { mutableStateOf(!prefs.getBoolean("closed", false)) }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Label(
            "${if (open) "▾" else "▸"}  Notes" + if (mine.isNotEmpty()) " (${mine.size})" else "",
            Modifier.fillMaxWidth().clickable {
                open = !open
                prefs.edit().putBoolean("closed", !open).apply()
            }.padding(vertical = 8.dp),
        )
        // A note being edited is saved as it leaves the screen.
        if (!open) return@Column
        if (mine.isEmpty()) Text("No notes are linked to this goal or its sub-goals. Link one from its menu in Record.", style = Type.bodySmall)
        mine.forEach { note ->
            val others = note.goalIds.filter { it != goalId && it in inside }.mapNotNull { names[it] }
            if (others.isNotEmpty()) Text("About " + others.joinToString(", "), style = Type.label)
            androidx.compose.runtime.key(note.id) { SubNoteSection(repo, note, 1, sections, onOpen) }
        }
    }
}
