package dev.lesfric.feature.record

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.network.json
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** Saves a note's title and blocks a moment after typing stops, one request at a time. Main thread only. */
internal class NoteSaver(private val repo: RecordRepository, note: Note) {
    private val id = note.id
    private var revision = note.revision
    var title by mutableStateOf(note.title)
        private set
    /** The blocks as they are now, saved or not. */
    var blocks: String = note.blocks.toString()
        private set
    private var pendingTitle: String? = null
    private var pendingBlocks: String? = null
    private var timer: Job? = null
    private val sending = Mutex()
    private var inFlight = false

    var error by mutableStateOf<String?>(null)
        private set
    var saving by mutableStateOf(false)
        private set

    val hasUnsaved get() = pendingTitle != null || pendingBlocks != null || inFlight

    fun rename(value: String) {
        title = value.take(200)
        pendingTitle = title
        soon()
    }

    fun edit(value: String) {
        if (value == blocks) return
        blocks = value
        pendingBlocks = value
        soon()
    }

    private fun soon() {
        saving = true
        timer?.cancel()
        timer = repo.scope.launch {
            delay(900)
            // Not a child of the timer: typing again must not cancel a request that is on its way.
            repo.scope.launch { flush() }
        }
    }

    suspend fun flush() = sending.withLock {
        timer?.cancel()
        val name = pendingTitle
        val body = pendingBlocks
        if (name == null && body == null) return@withLock
        pendingTitle = null
        pendingBlocks = null
        inFlight = true
        try {
            val saved = repo.patch(id, buildJsonObject {
                put("revision", revision)
                if (name != null) put("title", name)
                if (body != null) put("blocks", json.decodeFromString<JsonArray>(body))
            })
            revision = saved.revision
            error = null
            saving = pendingTitle != null || pendingBlocks != null
            if (name != null) repo.titleSaved()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            // Keep what wasn't saved, under anything typed since.
            pendingTitle = pendingTitle ?: name
            pendingBlocks = pendingBlocks ?: body
            error = e.displayMessage()
            saving = false
        } finally {
            inFlight = false
        }
    }
}
