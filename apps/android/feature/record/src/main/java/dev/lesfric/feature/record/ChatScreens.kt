package dev.lesfric.feature.record

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lesfric.core.ui.Shape
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.SearchChoice
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private fun clipboard(context: Context) = context.getSystemService(ClipboardManager::class.java)

private fun clipboardText(context: Context): String =
    clipboard(context).primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)?.toString().orEmpty()

private fun openChatGpt(context: Context) {
    val app = context.packageManager.getLaunchIntentForPackage("com.openai.chatgpt")
    try {
        context.startActivity(app ?: Intent(Intent.ACTION_VIEW, Uri.parse("https://chatgpt.com/")))
    } catch (e: ActivityNotFoundException) {
        Toast.makeText(context, "Nothing on this phone can open ChatGPT", Toast.LENGTH_LONG).show()
    }
}

@Composable
private fun Page(title: String, onBack: () -> Unit, content: @Composable () -> Unit) {
    Column(
        Modifier.fillMaxSize().statusBarsPadding().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        TopBar(onBack)
        Text(title, style = Type.title.copy(fontSize = 26.sp, lineHeight = 31.sp))
        content()
    }
}

@Composable
internal fun NewFromChatScreen(repo: RecordRepository, target: String?, onBack: () -> Unit, onMade: (String) -> Unit) {
    val context = LocalContext.current
    val notes = load(Unit) { repo.notes() }
    val action = rememberAction()
    var noteId by rememberSaveable { mutableStateOf(target.orEmpty()) }
    var startFrom by rememberSaveable { mutableStateOf("") }
    var instruction by rememberSaveable { mutableStateOf("") }
    var elsewhere by rememberSaveable { mutableStateOf(false) }
    var conversation by remember { mutableStateOf("") }

    Page("Notes from a chat", onBack) {
        Text("You get a prompt to paste into the chat. Then you bring the reply back here.", style = Type.bodySmall)
        SearchChoice("Build on", places(notes.data.orEmpty(), "A new note"), noteId) { noteId = it }
        LTextField("Start from (optional)", startFrom, { startFrom = it.take(300) }, placeholder = "The first words of a message in the chat")
        LTextField("Anything to add? (optional)", instruction, { instruction = it.take(1000) }, placeholder = "focus on deadlocks")
        if (!elsewhere) {
            LButton("The conversation is somewhere else", { elsewhere = true }, variant = Variant.Ghost)
        } else {
            Text("Paste it here, and the prompt will carry it into a new chat.", style = Type.bodySmall)
            LButton("Paste from clipboard", { conversation = clipboardText(context).take(100_000) })
            if (conversation.isNotEmpty()) Label("${conversation.length} characters pasted")
            LTextField("Conversation", conversation, { conversation = it.take(100_000) }, singleLine = false, minLines = 4)
        }
        ErrorNote(action.error ?: notes.error)
        LButton("Make the prompt", {
            action.run { onMade(repo.createJob(noteId.ifEmpty { null }, startFrom, instruction, conversation).id) }
        }, Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = !action.busy)
    }
}

@Composable
internal fun JobScreen(repo: RecordRepository, id: String, onBack: () -> Unit, onApplied: (noteId: String?) -> Unit) {
    val revision by repo.revision.collectAsState()
    val loaded = load(id, revision) { repo.job(id) }
    val action = rememberAction()
    val job = loaded.data

    Page(job?.title ?: "Loading…", onBack) {
        ErrorNote(loaded.error ?: action.error)
        when (job?.status) {
            "awaiting_reply" -> PromptStep(repo, job)
            "review" -> Review(repo, job, onApplied)
            "applied" -> Text("These notes are already in your tree.", style = Type.bodySmall)
        }
        if (job != null && job.status != "applied") {
            LButton("Discard", {
                action.run {
                    repo.discard(id)
                    onBack()
                }
            }, variant = Variant.Ghost, enabled = !action.busy)
        }
    }
}

@Composable
private fun PromptStep(repo: RecordRepository, job: Job) {
    val context = LocalContext.current
    val action = rememberAction()
    var reply by remember(job.id) { mutableStateOf("") }

    Step(1, "Send this prompt in your chat") {
        Text(job.prompt, style = Type.bodySmall, maxLines = 5, overflow = TextOverflow.Ellipsis, modifier = Modifier.fillMaxWidth().background(Tokens.raised, Shape).padding(14.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            LButton("Copy", {
                clipboard(context).setPrimaryClip(ClipData.newPlainText("Prompt", job.prompt))
                Toast.makeText(context, "Prompt copied", Toast.LENGTH_SHORT).show()
            }, Modifier.weight(1f), variant = Variant.Primary)
            LButton("Open ChatGPT", { openChatGpt(context) }, Modifier.weight(1f))
        }
    }
    Step(2, "Bring the reply back") {
        Text("When it has finished, press Copy under the reply, then paste it here.", style = Type.bodySmall)
        LButton("Paste the reply", {
            reply = clipboardText(context)
            action.error = if (reply.isBlank()) "There's nothing on the clipboard" else null
        }, Modifier.fillMaxWidth())
        if (reply.isNotBlank()) {
            // Only the two ends: a long reply in a text box makes the phone crawl.
            Column(Modifier.fillMaxWidth().background(Tokens.raised, Shape).padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Label("${reply.length} characters")
                Text(reply.take(200), style = Type.bodySmall, maxLines = 4, overflow = TextOverflow.Ellipsis)
                Text("… " + reply.takeLast(80), style = Type.bodySmall, maxLines = 2)
            }
        }
    }
    ErrorNote(action.error)
    LButton("Read the reply", { action.run { repo.reply(job.id, reply) } }, Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = !action.busy && reply.isNotBlank())
}

@Composable
private fun Review(repo: RecordRepository, job: Job, onApplied: (String?) -> Unit) {
    val context = LocalContext.current
    val notes = load(Unit) { repo.notes() }
    val action = rememberAction()
    // Corrections touch your own words, so they are off until you tick them.
    val accepted = remember(job.id) { mutableStateMapOf<String, Boolean>().apply { job.changes.forEach { put(it.id, it.type != "correct") } } }
    val titles = remember(job.id) { mutableStateMapOf<String, String>().apply { job.changes.forEach { put(it.id, it.title) } } }
    // Only where you chose something other than what was suggested.
    val parents = remember(job.id) { mutableStateMapOf<String, String>() }
    // Questions left unticked, as "change id/position".
    val dropped = remember(job.id) { mutableStateMapOf<String, Boolean>() }

    job.changes.forEach { change ->
        val on = accepted[change.id] == true
        Column(Modifier.fillMaxWidth().card().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(Modifier.fillMaxWidth().clickable { accepted[change.id] = !on }, verticalAlignment = Alignment.CenterVertically) {
                Checkbox(on, { accepted[change.id] = it })
                Text(
                    when (change.type) {
                        "new" -> "New note"
                        "correct" -> "Correction in ${change.title}"
                        "cards" -> "Questions on ${change.title}"
                        else -> "Add to ${change.title} · ${change.sectionTitle ?: "at the end"}"
                    },
                    style = Type.name,
                )
            }
            if (change.type == "new") {
                LTextField("Title", titles[change.id].orEmpty(), { titles[change.id] = it.take(200) })
                if (job.changes.any { it.id == change.parentChangeId }) {
                    Text("Inside “${titles[change.parentChangeId]}”", style = Type.bodySmall)
                } else {
                    SearchChoice(
                        "Where it goes",
                        places(notes.data.orEmpty(), "On its own (a subject)"),
                        parents[change.id] ?: change.parentNoteId.orEmpty(),
                    ) { parents[change.id] = it }
                }
            }
            change.oldText?.takeIf { change.type == "correct" }?.let {
                Text(it, style = Type.bodySmall.copy(textDecoration = TextDecoration.LineThrough, color = Tokens.text3))
            }
            BlocksPreview(change.blocks)
            if (change.cards.isNotEmpty()) Label("Questions")
            change.cards.forEachIndexed { index, card ->
                val key = "${change.id}/$index"
                val kept = dropped[key] != true
                Row(Modifier.fillMaxWidth().clickable { dropped[key] = kept }, verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(kept, { dropped[key] = !it })
                    Column {
                        Text(card.question, style = Type.bodySmall)
                        Text(card.options.firstOrNull() ?: card.answer, style = Type.bodySmall.copy(color = Tokens.text3))
                    }
                }
            }
        }
    }
    ErrorNote(action.error ?: notes.error)
    LButton("Add to my notes", {
        action.run {
            val result = repo.apply(job.id, job.changes.filter { accepted[it.id] == true }.map { change ->
                buildJsonObject {
                    put("changeId", change.id)
                    put("cards", JsonArray(change.cards.indices.filter { dropped["${change.id}/$it"] != true }.map { JsonPrimitive(it) }))
                    if (change.type == "new") put("title", titles[change.id].orEmpty())
                    parents[change.id]?.let { put("parentNoteId", JsonPrimitive(it.ifEmpty { null })) }
                }
            })
            if (result.skipped > 0) {
                Toast.makeText(context, "${result.skipped} correction(s) no longer matched your text and were left out.", Toast.LENGTH_LONG).show()
            }
            onApplied(result.noteIds.firstOrNull())
        }
    }, Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = !action.busy && job.changes.any { accepted[it.id] == true })
}
