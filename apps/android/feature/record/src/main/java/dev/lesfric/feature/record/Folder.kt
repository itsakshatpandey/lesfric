package dev.lesfric.feature.record

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** A folder: a name and what is inside it. It has no text of its own. */
@Composable
internal fun FolderScreen(repo: RecordRepository, folder: Note, onBack: () -> Unit, onOpen: (String) -> Unit, go: (route: String) -> Unit) {
    BackHandler(onBack = onBack)
    val revision by repo.revision.collectAsState()
    val notes = load(folder.id, revision) { repo.notes() }
    val action = rememberAction()
    var name by remember(folder.id) { mutableStateOf(folder.title) }
    var saved by remember(folder.id) { mutableStateOf(folder.title) }
    var version by remember(folder.id) { mutableStateOf(folder.revision) }
    var deleting by remember { mutableStateOf(false) }
    val inside = notes.data.orEmpty().filter { it.parentNoteId == folder.id }
        .sortedWith(compareByDescending<NoteSummary> { it.isFolder }.thenBy { it.order })

    Column(
        Modifier.fillMaxSize().statusBarsPadding().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        TopBar(onBack) { Tile(true, 40) }
        LTextField("Folder name", name, { name = it.take(200) }, placeholder = "Untitled folder")
        if (name.trim() != saved) {
            LButton("Save name", {
                action.run {
                    val next = repo.patch(folder.id, buildJsonObject { put("revision", version); put("title", name.trim()) })
                    version = next.revision
                    saved = next.title
                    repo.titleSaved()
                }
            }, Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = !action.busy)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            LButton("Note here", { action.run { onOpen(repo.createNote(folder.id).id) } }, Modifier.weight(1f), enabled = !action.busy)
            LButton("Folder here", { action.run { onOpen(repo.createNote(folder.id, folder = true).id) } }, Modifier.weight(1f), enabled = !action.busy)
        }
        RevisionButtons(repo, notes.data.orEmpty(), folder.id, canAsk = false, go = go)
        ErrorNote(action.error ?: notes.error)
        if (inside.isEmpty()) Text("Empty. Add a note here, or move notes into it.", style = Type.bodySmall)
        inside.forEachIndexed { index, note ->
            Column(Modifier.fillMaxWidth().enter(index).card()) {
                val within = notes.data.orEmpty().count { it.parentNoteId == note.id }
                NoteRow(note.title, note.isFolder, if (within > 0) "$within inside" else null, { onOpen(note.id) })
            }
        }
        LButton("Delete folder", { deleting = true }, Modifier.fillMaxWidth(), variant = Variant.Ghost)
    }

    if (deleting) Sheet("Delete this folder?", { deleting = false }) {
        Text(
            if (inside.isNotEmpty()) "It has notes inside it. Delete the whole branch, or move them up a level?" else "This cannot be undone.",
            style = Type.bodySmall,
        )
        fun remove(strategy: String) = action.run {
            repo.delete(folder.id, strategy)
            deleting = false
            onBack()
        }
        if (inside.isNotEmpty()) LButton("Move them up", { remove("reparent") }, Modifier.fillMaxWidth())
        LButton(if (inside.isNotEmpty()) "Delete the branch" else "Delete", { remove("cascade") }, Modifier.fillMaxWidth(), variant = Variant.Danger)
        ErrorNote(action.error)
    }
}
