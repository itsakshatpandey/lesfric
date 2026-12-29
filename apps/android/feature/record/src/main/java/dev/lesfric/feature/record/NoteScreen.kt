package dev.lesfric.feature.record

import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.LifecycleResumeEffect
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.SearchChoice
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.IOException
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

@Composable
internal fun NoteScreen(repo: RecordRepository, id: String, onBack: () -> Unit, onOpen: (String) -> Unit, onBuild: (String) -> Unit, go: (route: String) -> Unit) {
    // Bumped to fetch the note afresh, after a restore or a clash.
    var generation by remember(id) { mutableStateOf(0) }
    val loaded = load(id to generation) { repo.note(id) }
    val note = loaded.data
    if (note == null) {
        BackHandler(onBack = onBack)
        Column(Modifier.fillMaxSize().statusBarsPadding().padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            LButton("Back", onBack)
            if (loaded.error == null) Text("Loading…", style = Type.bodySmall) else ErrorNote(loaded.error)
            if (loaded.error != null) LButton("Try again", { generation++ })
        }
        return
    }
    if (note.isFolder) {
        FolderScreen(repo, note, onBack, onOpen, go)
        return
    }
    val saver = remember(note) { repo.saver(note) }
    OpenNote(repo, note, saver, onBack, onOpen, onBuild, go) {
        repo.forget(id)
        generation++
    }
}

private enum class Panel { Menu, Move, Versions, Delete, Goals }

@Composable
private fun OpenNote(
    repo: RecordRepository,
    note: Note,
    saver: NoteSaver,
    onBack: () -> Unit,
    onOpen: (String) -> Unit,
    onBuild: (String) -> Unit,
    go: (String) -> Unit,
    reload: () -> Unit,
) {
    val context = LocalContext.current
    val editor = remember(saver) { EditorHandle() }
    val revision by repo.revision.collectAsState()
    val notes = load(note.id, revision) { repo.notes() }
    val action = rememberAction()
    var panel by remember { mutableStateOf<Panel?>(null) }
    var goalIds by remember(note.id) { mutableStateOf(note.goalIds) }
    var pdf by remember { mutableStateOf<ByteArray?>(null) }
    val hasChildren = notes.data.orEmpty().any { it.parentNoteId == note.id }
    // Sub-notes shown under this note, each as a section that can be written in.
    val below = textNotesBelow(notes.data.orEmpty(), note.id)
    var together by rememberSaveable { mutableStateOf(true) }
    val combined = together && below.isNotEmpty()
    val sections = remember(note.id) { mutableStateMapOf<String, Open>() }
    var mainHeight by remember(saver) { mutableIntStateOf(220) }

    suspend fun save() {
        editor.document()?.let(saver::edit)
        saver.flush()
        sections.values.toList().forEach { s ->
            s.handle.document()?.let(s.saver::edit)
            s.saver.flush()
        }
    }
    val sectionError = sections.values.firstNotNullOfOrNull { it.saver.error }
    val sectionSaving = sections.values.any { it.saver.saving }
    /** Saves, then does [next]; stays put if saving failed. */
    fun leave(next: () -> Unit) {
        repo.scope.launch {
            save()
            if (saver.error == null && sections.values.none { it.saver.error != null }) next()
        }
    }
    // Back always leaves. Anything unsaved is kept and is there when the note is opened again.
    fun back() {
        repo.scope.launch {
            save()
            if (saver.error != null) Toast.makeText(context, "Not saved yet. Open the note again to retry.", Toast.LENGTH_LONG).show()
            onBack()
        }
    }
    BackHandler { back() }
    LifecycleResumeEffect(saver) {
        onPauseOrDispose { repo.scope.launch { saver.flush() } }
    }

    val write = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/pdf")) { to: Uri? ->
        val bytes = pdf
        pdf = null
        if (to != null && bytes != null) action.run {
            withContext(Dispatchers.IO) {
                (context.contentResolver.openOutputStream(to) ?: throw IOException("Can't write there")).use { it.write(bytes) }
            }
            Toast.makeText(context, "PDF saved", Toast.LENGTH_SHORT).show()
        }
    }

    fun export(children: Boolean) {
        panel = null
        action.run {
            save()
            pdf = repo.pdf(note.id, children)
            write.launch(saver.title.replace(Regex("[^\\w -]+"), "").trim().ifEmpty { "note" } + ".pdf")
        }
    }

    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            TopBar({ back() }, trailing = { IconTap(Icons.Rounded.MoreVert, "More", { panel = Panel.Menu }) }) {
                Chip(if (action.busy) "Working…" else if (saver.saving || sectionSaving) "Saving…" else if (saver.error != null || sectionError != null) "Not saved" else "Saved")
            }
            ErrorNote(saver.error ?: action.error)
            if (saver.error != null) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                LButton("Save again", { repo.scope.launch { save() } }, Modifier.weight(1f))
                LButton("Discard mine, reload", reload, Modifier.weight(1f), variant = Variant.Ghost)
            }
            BasicTextField(
                saver.title,
                { saver.rename(it) },
                textStyle = Type.title.copy(fontSize = 26.sp, lineHeight = 31.sp),
                cursorBrush = SolidColor(Tokens.signal),
                modifier = Modifier.fillMaxWidth().semantics { contentDescription = "Title" },
                decorationBox = { field ->
                    if (saver.title.isEmpty()) Text("Untitled", style = Type.title.copy(fontSize = 26.sp, color = Tokens.text3))
                    field()
                },
            )
        }
        if (combined) {
            // The page scrolls, and each editor is as tall as its text.
            Column(
                Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                androidx.compose.runtime.key(saver, "combined") {
                    BlockEditor(
                        repo, note.id, "load", saver.blocks, editor, Tokens.bg, saver::edit, { action.error = it },
                        Modifier.fillMaxWidth().height(mainHeight.dp), onSize = { mainHeight = it.coerceAtLeast(160) },
                    )
                }
                Label("Inside this note")
                below.forEach { (sub, depth) ->
                    androidx.compose.runtime.key(sub.id) {
                        SubNoteSection(repo, sub, depth, sections) { id -> leave { onOpen(id) } }
                    }
                }
            }
        } else {
            androidx.compose.runtime.key(saver) {
                BlockEditor(repo, note.id, "load", saver.blocks, editor, Tokens.bg, saver::edit, { action.error = it }, Modifier.weight(1f).fillMaxWidth())
            }
        }
    }

    when (panel) {
        Panel.Menu -> Sheet(noteName(saver.title), { panel = null }) {
            val wide = Modifier.fillMaxWidth()
            LButton("Build on this from a chat", { panel = null; leave { onBuild(note.id) } }, wide, variant = Variant.Primary)
            LButton("Add a sub-note", {
                panel = null
                action.run {
                    save()
                    val child = repo.createNote(note.id)
                    onOpen(child.id)
                }
            }, wide)
            if (below.isNotEmpty()) LButton(if (together) "Show sub-notes on their own" else "Show sub-notes below this note", { together = !together; panel = null }, wide)
            LButton(if (goalIds.isEmpty()) "Link to goals" else "Goals (${goalIds.size})", { panel = Panel.Goals }, wide)
            LButton("Move", { panel = Panel.Move }, wide)
            LButton("Save as PDF", { export(false) }, wide)
            if (hasChildren) LButton("Save as PDF with sub-notes", { export(true) }, wide)
            RevisionButtons(repo, notes.data.orEmpty(), note.id, canAsk = true) { to ->
                panel = null
                leave { go(to) }
            }
            LButton("Earlier versions", { panel = Panel.Versions }, wide)
            LButton("Delete note", { panel = Panel.Delete }, wide, variant = Variant.Ghost)
        }

        Panel.Goals -> Sheet("Goals this note is about", { panel = null }) {
            var goalList by remember { mutableStateOf<List<GoalName>?>(null) }
            var query by remember { mutableStateOf("") }
            val loadedGoals = load(Unit) { repo.goals() }
            loadedGoals.data?.let { if (goalList == null) goalList = it }
            fun link(next: List<String>) {
                goalIds = next
                action.run {
                    repo.patch(note.id, buildJsonObject { put("goalIds", kotlinx.serialization.json.JsonArray(next.map(::JsonPrimitive))) })
                    repo.invalidate()
                }
            }
            ErrorNote(loadedGoals.error ?: action.error)
            dev.lesfric.core.ui.LTextField("Search goals, or type a new one", query, { query = it })
            val all = goalList.orEmpty()
            val shown = all.filter { dev.lesfric.core.ui.matches(query.trim(), it.name) }
            if (all.isEmpty() && loadedGoals.error == null && query.isBlank()) Text("No goals yet. Type a name to make one.", style = Type.bodySmall)
            shown.forEach { goal ->
                val on = goal.id in goalIds
                val parent = all.firstOrNull { it.id == goal.parentGoalId }?.name
                LButton(
                    (if (on) "✓  " else "") + goal.name + (parent?.let { "  ·  in $it" } ?: ""),
                    { link(if (on) goalIds - goal.id else goalIds + goal.id) },
                    Modifier.fillMaxWidth(),
                    variant = if (on) Variant.Primary else Variant.Default,
                )
            }
            val typed = query.trim()
            if (typed.isNotEmpty() && all.none { it.name.equals(typed, ignoreCase = true) }) {
                LButton("+  Create goal “$typed”", {
                    action.run {
                        val made = repo.createGoal(typed)
                        goalList = all + made
                        query = ""
                        link(goalIds + made.id)
                    }
                }, Modifier.fillMaxWidth(), variant = Variant.Ghost, enabled = !action.busy)
            }
        }

        Panel.Move -> Sheet("Move this note", { panel = null }) {
            // Not into itself or anything inside it.
            val all = notes.data.orEmpty()
            val inside = HashSet<String>().apply {
                add(note.id)
                inTreeOrder(all).forEach { (n, _) -> if (n.parentNoteId in this) add(n.id) }
            }
            val here = all.firstOrNull { it.id == note.id }?.parentNoteId
            SearchChoice("Inside", places(all.filter { it.id !in inside }, "On its own (a subject)"), here.orEmpty()) { to ->
                panel = null
                action.run { repo.move(note.id, to.ifEmpty { null }) }
            }
        }

        Panel.Versions -> Sheet("Earlier versions", { panel = null }) {
            val versions = load(Unit) { repo.versions(note.id) }
            var shown by remember { mutableStateOf<String?>(null) }
            ErrorNote(versions.error)
            if (versions.data?.isEmpty() == true) Text("No earlier versions yet.", style = Type.bodySmall)
            versions.data.orEmpty().forEach { version ->
                Column(Modifier.fillMaxWidth().card().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        DateTimeFormatter.ofPattern("d MMM, HH:mm").format(Instant.parse(version.savedAt).atZone(ZoneId.systemDefault())),
                        style = Type.body,
                        modifier = Modifier.fillMaxWidth().clickable { shown = if (shown == version.id) null else version.id },
                    )
                    if (shown == version.id) {
                        BlocksPreview(version.blocks)
                        LButton("Restore this one", {
                            panel = null
                            action.run {
                                save()
                                val now = repo.note(note.id)
                                repo.patch(note.id, buildJsonObject {
                                    put("revision", now.revision)
                                    put("title", version.title)
                                    put("blocks", version.blocks)
                                    put("keepVersion", true)
                                })
                                reload()
                            }
                        })
                    }
                }
            }
        }

        Panel.Delete -> Sheet("Delete this note?", { panel = null }) {
            Text(
                if (hasChildren) "It has notes inside it. Delete the whole branch, or move them up a level?" else "This cannot be undone.",
                style = Type.bodySmall,
            )
            fun remove(strategy: String) = action.run {
                repo.delete(note.id, strategy)
                panel = null
                onBack()
            }
            if (hasChildren) LButton("Move them up", { remove("reparent") }, Modifier.fillMaxWidth())
            LButton(if (hasChildren) "Delete the branch" else "Delete", { remove("cascade") }, Modifier.fillMaxWidth(), variant = Variant.Danger)
            ErrorNote(action.error)
        }

        null -> Unit
    }
}
