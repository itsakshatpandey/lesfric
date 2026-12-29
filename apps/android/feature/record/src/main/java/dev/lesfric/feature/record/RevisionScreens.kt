package dev.lesfric.feature.record

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Shape
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import kotlinx.coroutines.launch

/** What is waiting to be revised. Nothing at all when nothing is due. */
@Composable
fun ReviseNotice(repo: RecordRepository, onOpen: () -> Unit) {
    val revision by repo.revision.collectAsState()
    val session = load(Unit, revision) { repo.cardSession() }.data ?: return
    val count = session.cards.size
    if (count == 0) return
    Column(Modifier.fillMaxWidth().card().clickable(onClick = onOpen).padding(16.dp)) {
        Text("Revise", style = Type.name)
        val waiting = if (session.due > count) " · ${session.due} waiting" else ""
        Text("$count ${if (count == 1) "question" else "questions"}, about ${maxOf(1, count / 2)} min$waiting", style = Type.bodySmall)
    }
}

/** Whether a note is asked about: it follows the nearest switch at or above it, on by default. */
private fun isRevised(notes: List<NoteSummary>, id: String): Boolean {
    val byId = notes.associateBy { it.id }
    var at = byId[id]
    while (at != null && at.revise == null) at = byId[at.parentNoteId]
    return at?.revise ?: true
}

/** The switch for asking about a note and all under it, and the ways to reread and to ask. */
@Composable
internal fun RevisionButtons(repo: RecordRepository, notes: List<NoteSummary>, noteId: String, canAsk: Boolean, go: (route: String) -> Unit) {
    val action = rememberAction()
    val on = isRevised(notes, noteId)
    val wide = Modifier.fillMaxWidth()
    LButton(if (on) "Revision is on · turn off" else "Revision is off · turn on", {
        action.run { repo.setRevise(noteId, !on) }
    }, wide, enabled = !action.busy && notes.isNotEmpty())
    LButton("Revise by reading", { go("read/$noteId") }, wide)
    if (canAsk) LButton("Make questions", { action.run { go("job/${repo.askQuestions(noteId).id}") } }, wide, enabled = !action.busy)
    ErrorNote(action.error)
}

@Composable
private fun Screen(onBack: () -> Unit, content: @Composable () -> Unit) {
    Column(
        Modifier.fillMaxSize().statusBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        TopBar(onBack)
        content()
    }
}

/** Rereading: the key points of a note and those under it, one at a time. Nothing is scored. */
@Composable
internal fun ReadScreen(repo: RecordRepository, id: String, onBack: () -> Unit, onOpen: (String) -> Unit) {
    val loaded = load(id) { repo.revisionPages(id) }
    var at by remember(id) { mutableStateOf(0) }
    Screen(onBack) {
        ErrorNote(loaded.error)
        val pages = loaded.data
        val page = pages?.getOrNull(at)
        if (pages == null) {
            if (loaded.error == null) Text("Loading…", style = Type.bodySmall)
        } else if (page == null) {
            Text("Nothing written here to revise yet.", style = Type.bodySmall)
        } else {
            Label("${at + 1} of ${pages.size}")
            Text(page.title, style = Type.title.copy(fontSize = 24.sp, lineHeight = 29.sp))
            BlocksPreview(page.blocks)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                LButton("Previous", { at-- }, Modifier.weight(1f), enabled = at > 0)
                LButton("Next", { at++ }, Modifier.weight(1f), variant = Variant.Primary, enabled = at < pages.lastIndex)
            }
            LButton("Open note", { onOpen(page.noteId) }, Modifier.fillMaxWidth(), variant = Variant.Ghost)
        }
    }
}

/** [again]: forgotten earlier in this session, so it was already scored. */
private data class Turn(val card: SessionCard, val again: Boolean, val key: Int)

@Composable
internal fun ReviseScreen(repo: RecordRepository, onBack: () -> Unit, onOpen: (String) -> Unit) {
    var round by remember { mutableStateOf(0) }
    val loaded = load(round) { repo.cardSession() }
    Screen(onBack) {
        ErrorNote(loaded.error)
        val session = loaded.data
        if (session == null) {
            if (loaded.error == null) Text("Loading…", style = Type.bodySmall)
        } else {
            key(session) { Session(repo, session, onBack, onOpen) { round++ } }
        }
    }
}

@Composable
private fun Session(repo: RecordRepository, session: CardSession, onBack: () -> Unit, onOpen: (String) -> Unit, more: () -> Unit) {
    val queue = remember { mutableStateListOf<Turn>().apply { addAll(session.cards.mapIndexed { i, c -> Turn(c, false, i) }) } }
    val action = rememberAction()
    var error by remember { mutableStateOf<String?>(null) }
    val total = session.cards.size

    /** Runs on the repository's scope, so an answer is saved even if you leave at once. */
    fun send(block: suspend () -> Unit) {
        repo.scope.launch { runCatching { block() }.onFailure { error = "That answer wasn't saved" } }
    }

    ErrorNote(error ?: action.error)
    val turn = queue.firstOrNull()
    if (turn == null) {
        Text(if (total == 0) "Nothing to revise right now" else "Done for now", style = Type.title.copy(fontSize = 24.sp, lineHeight = 29.sp))
        if (session.due > total) LButton("${session.due - total} more waiting", more, Modifier.fillMaxWidth(), variant = Variant.Primary)
        LButton("Back to notes", onBack, Modifier.fillMaxWidth())
        return
    }
    key(turn.key) {
        Question(
            turn.card, turn.again,
            progress = "${total - queue.map { it.card.id }.distinct().size + 1} of $total",
            onRate = { rating ->
                if (!turn.again) send { repo.reviewCard(turn.card.id, rating) }
                queue.removeAt(0)
                if (rating == "again") queue.add(Turn(turn.card, true, turn.key + total))
            },
            onDrop = {
                send { repo.deleteCard(turn.card.id) }
                queue.removeAll { it.card.id == turn.card.id }
            },
            onEdit = { question, answer ->
                send { repo.editCard(turn.card.id, question, answer) }
                queue[0] = turn.copy(card = turn.card.copy(question = question, answer = answer))
            },
            onOpen = { onOpen(turn.card.noteId) },
        )
    }
}

private fun plain(text: String) = text.lowercase().filter { it.isLetterOrDigit() }

private fun wait(days: Int) = when {
    days < 1 -> "today"
    days == 1 -> "1 day"
    else -> "$days days"
}

@Composable
private fun Question(
    card: SessionCard,
    again: Boolean,
    progress: String,
    onRate: (String) -> Unit,
    onDrop: () -> Unit,
    onEdit: (question: String, answer: String) -> Unit,
    onOpen: () -> Unit,
) {
    var shown by remember { mutableStateOf(false) }
    var typed by remember { mutableStateOf("") }
    val picked = remember { mutableStateListOf<Int>() }
    val order = remember { card.options.indices.shuffled() }
    var editing by remember { mutableStateOf(false) }
    val wide = Modifier.fillMaxWidth()
    val chooses = card.type == "mcq" || card.type == "order"

    Label("$progress · ${card.noteTitle}${if (again) " · once more" else ""}")
    if (editing) {
        var question by remember { mutableStateOf(card.question) }
        var answer by remember { mutableStateOf(card.answer) }
        LTextField("Question", question, { question = it.take(2000) }, singleLine = false, minLines = 3)
        LTextField("Answer", answer, { answer = it.take(4000) }, singleLine = false, minLines = 4)
        LButton("Save", {
            onEdit(question.trim(), answer.trim())
            editing = false
        }, wide, variant = Variant.Primary, enabled = question.isNotBlank())
        LButton("Cancel", { editing = false }, wide, variant = Variant.Ghost)
        return
    }
    Text(card.question, style = Type.name)

    if (chooses) order.forEach { i ->
        val place = picked.indexOf(i)
        val right = shown && card.type == "mcq" && i == 0
        val number = if (card.type == "order" && place >= 0) "${place + 1}.  " else ""
        LButton((if (right) "✓  " else "") + number + card.options[i], {
            picked.add(i)
            if (card.type == "mcq" || picked.size == card.options.size) shown = true
        }, wide, variant = if (place >= 0 || right) Variant.Primary else Variant.Default, enabled = !shown && place < 0)
    }
    if (!shown && !chooses) {
        val blank = card.type == "cloze"
        LTextField(if (blank) "Fill in the blank" else "Your answer (optional)", typed, { typed = it })
        LButton(if (blank) "Check" else "Show answer", { shown = true }, wide, variant = Variant.Primary)
    }

    if (shown) {
        // Whether the screen can tell by itself. Null: you are the judge.
        val right: Boolean? = when (card.type) {
            "mcq" -> picked.firstOrNull() == 0
            // Two steps may read the same, so the words are compared, not the positions.
            "order" -> picked.indices.all { card.options[picked[it]] == card.options[it] }
            "cloze" -> card.answer.split('|').any { plain(it) == plain(typed) }
            else -> null
        }
        if (right != null) Text(if (right) "Correct" else "Not quite", style = Type.name)
        if (typed.isNotBlank()) Text("You wrote: $typed", style = Type.bodySmall)
        val answer = buildString {
            if (card.type == "order") card.options.forEachIndexed { i, step -> appendLine("${i + 1}. $step") }
            append(if (card.type == "cloze") card.answer.split('|').joinToString(" or ") { it.trim() } else card.answer)
        }.trim()
        if (answer.isNotEmpty()) Text(answer, style = Type.bodySmall, modifier = wide.background(Tokens.raised, Shape).padding(14.dp))
        LButton("Open note", onOpen, wide, variant = Variant.Ghost)
        if (right == false) {
            LButton("Continue", { onRate("again") }, wide, variant = Variant.Primary)
            if (card.type == "cloze") LButton("I was right", { onRate("good") }, wide)
        } else {
            fun label(name: String, days: Int) = if (again) name else "$name · ${wait(days)}"
            LButton(label("Got it", card.days.good), { onRate("good") }, wide, variant = Variant.Primary)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (right == null) LButton(label("Forgot", card.days.again), { onRate("again") }, Modifier.weight(1f))
                LButton(label("Hard", card.days.hard), { onRate("hard") }, Modifier.weight(1f))
            }
        }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        LButton("Edit", { editing = true }, Modifier.weight(1f), variant = Variant.Ghost)
        LButton("Drop question", onDrop, Modifier.weight(1f), variant = Variant.Ghost)
    }
}
