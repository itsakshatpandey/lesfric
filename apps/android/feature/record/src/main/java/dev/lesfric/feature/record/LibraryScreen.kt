package dev.lesfric.feature.record

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.SideMenuButton
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card
import dev.lesfric.core.ui.matches

private fun count(n: Int, one: String) = if (n == 1) "1 $one" else "$n ${one}s"

/** The library: a way in from a chat, then every subject as a card that unfolds. */
@Composable
internal fun LibraryScreen(repo: RecordRepository, open: (String) -> Unit) {
    val revision by repo.revision.collectAsState()
    val notes = load(Unit, revision) { repo.notes() }
    val jobs = load(Unit, revision) { repo.jobs() }
    val action = rememberAction()
    var query by rememberSaveable { mutableStateOf("") }
    // The ids of what is unfolded, comma separated so that it survives leaving the screen.
    var unfolded by rememberSaveable { mutableStateOf("") }
    val openIds = unfolded.split(',').filter { it.isNotEmpty() }.toSet()

    val all = notes.data.orEmpty()
    val ids = all.map { it.id }.toSet()
    val children = all.sortedBy { it.order }.groupBy { note -> note.parentNoteId?.takeIf { it in ids } }
    val byId = all.associateBy { it.id }
    val inside = { note: NoteSummary -> children[note.id]?.let { count(it.size, "item") + " inside" } }

    Column(
        Modifier.fillMaxSize().statusBarsPadding().verticalScroll(rememberScrollState()).padding(start = 18.dp, end = 18.dp, top = 18.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(Modifier.enter(0), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Record", style = Type.title)
                val folders = all.count { it.isFolder }
                Text(
                    if (notes.data == null) "Your study notes" else count(all.size - folders, "note") + " · " + count(folders, "folder"),
                    style = Type.bodySmall,
                )
            }
            SideMenuButton()
        }

        Row(
            Modifier.fillMaxWidth().enter(1).tap { open("new/") }
                .background(Tokens.signal, RoundedCornerShape(28.dp)).padding(20.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Notes from a chat", style = Type.heading.copy(color = Tokens.onSignal))
                Text("Turn a ChatGPT conversation into study notes", style = Type.bodySmall.copy(color = Tokens.onSignal.copy(alpha = 0.65f)))
            }
            Box(Modifier.size(46.dp).background(Tokens.onSignal, CircleShape), contentAlignment = Alignment.Center) {
                Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = Tokens.signal)
            }
        }

        Row(Modifier.enter(2), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            listOf(false to "New note", true to "New folder").forEach { (folder, name) ->
                Row(
                    Modifier.weight(1f).tap { action.run { open("note/${repo.createNote(null, folder = folder).id}") } }.card().padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Tile(folder, 36)
                    Text(name, style = Type.body.copy(fontWeight = Type.heading.fontWeight), maxLines = 1)
                }
            }
        }

        ErrorNote(action.error ?: notes.error ?: jobs.error)
        if (notes.error != null) LButton("Try again", {
            action.run {
                notes.data = repo.notes()
                notes.error = null
                jobs.data = repo.jobs()
                jobs.error = null
            }
        })

        val waiting = jobs.data.orEmpty().filter { it.status != "applied" }
        if (waiting.isNotEmpty()) Label("Waiting for you")
        waiting.forEach { job ->
            Row(
                Modifier.fillMaxWidth().enter(3).tap { open("job/${job.id}") }.card().padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(job.title, style = Type.body, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                Chip(if (job.status == "review") "Review" else "Paste reply")
            }
        }

        if (all.size > 5 || query.isNotEmpty()) {
            Row(
                Modifier.fillMaxWidth().card(shape = Pill).padding(horizontal = 16.dp, vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Icon(Icons.Rounded.Search, null, tint = Tokens.text3)
                BasicTextField(
                    query,
                    { query = it },
                    singleLine = true,
                    textStyle = Type.body,
                    cursorBrush = SolidColor(Tokens.signal),
                    modifier = Modifier.weight(1f).semantics { contentDescription = "Search notes" },
                    decorationBox = { field ->
                        if (query.isEmpty()) Text("Search notes", style = Type.body.copy(color = Tokens.text3))
                        field()
                    },
                )
                if (query.isNotEmpty()) Text("Clear", style = Type.label, modifier = Modifier.tap { query = "" })
            }
        }

        if (notes.data?.isEmpty() == true) {
            Column(
                Modifier.fillMaxWidth().card().padding(28.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Tile(false, 56)
                Text("No notes yet", style = Type.heading)
                Text("Bring one over from a chat, or start a blank one.", style = Type.bodySmall)
            }
        }

        if (query.isNotBlank()) {
            val found = inTreeOrder(all).map { it.first }.filter { matches(query.trim(), noteName(it.title)) }
            if (found.isEmpty()) Text("Nothing called that.", style = Type.bodySmall)
            else Column(Modifier.fillMaxWidth().card().padding(vertical = 4.dp)) {
                found.forEach { note ->
                    val parent = note.parentNoteId?.let { byId[it] }?.let { "in " + noteName(it.title) }
                    NoteRow(note.title, note.isFolder, parent, { open("note/${note.id}") })
                }
            }
        } else {
            children[null].orEmpty().forEachIndexed { index, root ->
                Column(Modifier.fillMaxWidth().enter(3 + index).card().animateContentSize().padding(vertical = 4.dp)) {
                    @Composable
                    fun branch(note: NoteSummary, depth: Int) {
                        val has = !children[note.id].isNullOrEmpty()
                        val isOpen = note.id in openIds
                        NoteRow(
                            note.title, note.isFolder, inside(note), { open("note/${note.id}") }, depth,
                            expanded = if (has) isOpen else null,
                            onToggle = { unfolded = (if (isOpen) openIds - note.id else openIds + note.id).joinToString(",") },
                        )
                        if (isOpen) children[note.id].orEmpty().forEach { androidx.compose.runtime.key(it.id) { branch(it, depth + 1) } }
                    }
                    branch(root, 0)
                }
            }
        }
    }
}
