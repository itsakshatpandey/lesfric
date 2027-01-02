package dev.lesfric.feature.record

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import dev.lesfric.core.network.displayMessage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

internal fun noteName(title: String) = title.ifEmpty { "Untitled" }

/** The notes in reading order, each with its depth. */
internal fun inTreeOrder(notes: List<NoteSummary>): List<Pair<NoteSummary, Int>> {
    val ids = notes.map { it.id }.toSet()
    val children = notes.sortedBy { it.order }.groupBy { note -> note.parentNoteId?.takeIf { it in ids } }
    fun walk(parent: String?, depth: Int): List<Pair<NoteSummary, Int>> =
        children[parent].orEmpty().flatMap { listOf(it to depth) + walk(it.id, depth + 1) }
    return walk(null, 0)
}

/** Choices of where a note can go or build on, indented as a tree. */
internal fun places(notes: List<NoteSummary>, root: String): List<Pair<String, String>> =
    listOf("" to root) + inTreeOrder(notes).map { (note, depth) -> note.id to "    ".repeat(depth) + noteName(note.title) }

/** Everything below a note, in reading order, folders left out: they have no text to show. */
internal fun textNotesBelow(notes: List<NoteSummary>, id: String): List<Pair<NoteSummary, Int>> {
    val children = notes.sortedBy { it.order }.groupBy { it.parentNoteId }
    fun walk(parent: String, depth: Int): List<Pair<NoteSummary, Int>> =
        children[parent].orEmpty().flatMap { (if (it.isFolder) emptyList() else listOf(it to depth)) + walk(it.id, depth + 1) }
    return walk(id, 1)
}

/**
 * The notes that match, each followed by everything below it, in reading order, folders left
 * out. A match already below another one is listed once. Depth is 1 for the topmost match.
 */
internal fun textNotesWithBelow(notes: List<NoteSummary>, matches: (NoteSummary) -> Boolean): List<Pair<NoteSummary, Int>> {
    var top: Int? = null
    return inTreeOrder(notes).mapNotNull { (note, depth) ->
        if (top?.let { depth <= it } == true) top = null
        if (top == null && matches(note)) top = depth
        top?.takeUnless { note.isFolder }?.let { note to depth - it + 1 }
    }
}

internal class Loaded<T> {
    var data by mutableStateOf<T?>(null)
    var error by mutableStateOf<String?>(null)
}

/** Fetches again whenever [keys] change, keeping what was there meanwhile. */
@Composable
internal fun <T> load(vararg keys: Any?, fetch: suspend () -> T): Loaded<T> {
    val state = remember(keys.firstOrNull()) { Loaded<T>() }
    LaunchedEffect(*keys) {
        try {
            state.data = fetch()
            state.error = null
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            state.error = e.displayMessage()
        }
    }
    return state
}

/** One thing at a time: whether it is running, and what went wrong. */
internal class Action(private val scope: CoroutineScope) {
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<String?>(null)

    fun run(block: suspend () -> Unit) {
        if (busy) return
        busy = true
        error = null
        scope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.displayMessage()
            } finally {
                busy = false
            }
        }
    }
}

@Composable
internal fun rememberAction(): Action {
    val scope = rememberCoroutineScope()
    return remember { Action(scope) }
}
