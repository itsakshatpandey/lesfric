package dev.lesfric.feature.record

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshots.SnapshotStateMap
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.json
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray

/** A sub-note's saver and editor, kept by the screen so leaving can save them all. */
internal class Open(val saver: NoteSaver, val handle: EditorHandle)

/**
 * One sub-note, shown under its parent. It is read as plain text until "Edit here" is tapped,
 * which keeps a long chain of notes light: only the notes being edited run an editor.
 */
@Composable
internal fun SubNoteSection(
    repo: RecordRepository,
    summary: NoteSummary,
    depth: Int,
    open: SnapshotStateMap<String, Open>,
    onOpen: (String) -> Unit,
) {
    val loaded = load(summary.id) { repo.note(summary.id) }
    val note = loaded.data
    Column(
        Modifier.fillMaxWidth().padding(start = ((depth - 1) * 12).coerceAtMost(48).dp).card().padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (note == null) {
            Text(noteName(summary.title), style = Type.heading)
            if (loaded.error != null) ErrorNote(loaded.error) else Text("Loading…", style = Type.bodySmall)
            return@Column
        }
        val saver = remember(note) { repo.saver(note) }
        val handle = remember(saver) { EditorHandle() }
        DisposableEffect(saver) {
            open[note.id] = Open(saver, handle)
            onDispose {
                open.remove(note.id)
                repo.scope.launch { saver.flush() }
            }
        }
        var editing by rememberSaveable(note.id) { mutableStateOf(false) }
        var height by remember(saver) { mutableIntStateOf(120) }
        var failed by remember { mutableStateOf<String?>(null) }

        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            BasicTextField(
                saver.title,
                { saver.rename(it) },
                textStyle = Type.heading,
                cursorBrush = SolidColor(Tokens.signal),
                modifier = Modifier.weight(1f).semantics { contentDescription = "Title of ${noteName(saver.title)}" },
                decorationBox = { field ->
                    if (saver.title.isEmpty()) Text("Untitled", style = Type.heading.copy(color = Tokens.text3))
                    field()
                },
            )
            Text("Open", style = Type.label, modifier = Modifier.clickable { onOpen(note.id) }.padding(8.dp))
        }
        ErrorNote(saver.error ?: failed)
        if (editing) {
            key(saver, Tokens.dark) {
                BlockEditor(
                    repo, note.id, "load", saver.blocks, handle, Tokens.surface, saver::edit, { failed = it },
                    Modifier.fillMaxWidth().height(height.dp),
                    onSize = { height = it.coerceAtLeast(120) },
                )
            }
            LButton("Done", { editing = false })
        } else {
            val blocks = runCatching { json.decodeFromString<JsonArray>(saver.blocks) }.getOrDefault(note.blocks)
            if (blocks.isEmpty()) Text("Nothing written yet.", style = Type.bodySmall) else BlocksPreview(blocks)
            LButton("Edit here", { editing = true })
        }
    }
}
