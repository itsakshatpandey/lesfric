package dev.lesfric.feature.record

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.ui.DocumentSlots
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Tokens
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

fun documentSlots(repo: RecordRepository): DocumentSlots = object : DocumentSlots {
    @Composable
    override fun Editor(key: String, value: String, onSave: suspend (String) -> Unit) = Document(repo, key, value, onSave)
}

/** Saves a markdown text a moment after typing stops. Main thread only. */
internal class DocumentSaver(private val repo: RecordRepository, value: String) {
    var latest = value
        private set
    /** Every version written here, so that a late answer from the server isn't taken for news. */
    private val written = hashSetOf(value)
    private var pending: String? = null
    private var timer: Job? = null
    private val sending = Mutex()
    private var inFlight = false
    lateinit var save: suspend (String) -> Unit

    var error by mutableStateOf<String?>(null)
        private set
    var saving by mutableStateOf(false)
        private set

    val hasUnsaved get() = pending != null || inFlight

    fun edit(value: String) {
        latest = value
        written.add(value)
        pending = value
        saving = true
        timer?.cancel()
        timer = repo.scope.launch {
            delay(900)
            // Not a child of the timer: typing again must not cancel a request that is on its way.
            repo.scope.launch { flush() }
        }
    }

    /** True if [value] was changed somewhere else and should replace what is on screen. */
    fun take(value: String): Boolean {
        if (hasUnsaved || value == latest || value in written) return false
        latest = value
        written.add(value)
        return true
    }

    suspend fun flush() = sending.withLock {
        timer?.cancel()
        val next = pending ?: return@withLock
        pending = null
        inFlight = true
        try {
            save(next)
            error = null
            saving = pending != null
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            pending = pending ?: next
            error = e.displayMessage()
            saving = false
        } finally {
            inFlight = false
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun Document(repo: RecordRepository, id: String, value: String, onSave: suspend (String) -> Unit) {
    val saver = remember(id) { repo.document(id, value) }
    saver.save = onSave
    var generation by remember(saver) { mutableIntStateOf(0) }
    var height by remember(saver) { mutableIntStateOf(220) }
    var failed by remember { mutableStateOf<String?>(null) }
    val handle = remember(saver) { EditorHandle() }
    val into = remember { BringIntoViewRequester() }
    val scope = rememberCoroutineScope()
    val density = LocalDensity.current.density

    LaunchedEffect(value) { if (saver.take(value)) generation++ }
    DisposableEffect(saver) {
        onDispose { repo.scope.launch { saver.flush() } }
    }

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Label(if (saver.saving) "Saving…" else if (saver.error != null) "Not saved" else "Saved")
        ErrorNote(saver.error ?: failed)
        if (saver.error != null) LButton("Save again", { repo.scope.launch { saver.flush() } })
        key(saver, generation, Tokens.dark) {
            BlockEditor(
                repo,
                noteId = null,
                load = "loadMarkdown",
                content = saver.latest,
                handle = handle,
                background = Tokens.surface,
                onChange = saver::edit,
                onError = { failed = it },
                onSize = { height = it.coerceAtLeast(220) },
                // The page does the scrolling, so it has to follow the cursor.
                onCaret = { top, bottom ->
                    scope.launch { into.bringIntoView(Rect(0f, top * density, 1f, (bottom + 72) * density)) }
                },
                modifier = Modifier.fillMaxWidth().height(height.dp).bringIntoViewRequester(into),
            )
        }
    }
}
