package dev.lesfric.core.network

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancelChildren
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

internal const val NEW = "unsaved:"

/** Whether this is the id of a thing that only exists on this phone so far. */
fun isNew(id: String): Boolean = id.startsWith(NEW)

/**
 * Saving without making anyone wait. What is new or changed shows on every screen at once, marked
 * as not saved, and is sent in the background. What the server refused stays listed here, to be
 * tried again or let go. To be used from the main thread.
 */
object Unsaved {
    class Item internal constructor(
        /** The thing this is about. One that is new has an id of its own until it is saved. */
        val id: String,
        val name: String,
        /** Why it wasn't saved. Null while it is on its way. */
        val error: String?,
        internal val work: Work,
    ) {
        /** The same for as long as this takes, also when it is tried again. */
        val key: Any get() = work
    }

    internal class Work(
        val draw: (id: String) -> Change,
        /** What it waits its turn with. */
        val turn: String?,
        /** Whether it stays on screen when it is refused. */
        val stays: Boolean,
        val failed: () -> Unit,
        val send: suspend () -> String?,
    ) {
        val layer = Layer(noChange)
    }

    private val _items = MutableStateFlow<List<Item>>(emptyList())
    val items: StateFlow<List<Item>> = _items.asStateFlow()

    private val _version = MutableStateFlow(0)
    /** Moves whenever what is shown has to be put together again. */
    val version: StateFlow<Int> = _version.asStateFlow()

    // By name in tests, which have no main thread.
    internal var scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var made = 0
    private val turns = HashMap<String, Mutex>()

    /**
     * Something new. [draw] shows it under the id it is given: a made-up one, and then the real
     * one, which [send] returns. It stays on screen when it is refused, so that what was written
     * isn't lost, unless [stays] says otherwise. Things with the same [turn] are sent in order.
     * Returns the made-up id.
     */
    fun add(
        name: String, draw: (id: String) -> Change, turn: String? = null, stays: Boolean = true, failed: () -> Unit = {},
        send: suspend () -> String,
    ): String {
        val id = "$NEW${++made}"
        begin(Item(id, name, null, Work(draw, turn, stays, failed, send)))
        return id
    }

    /** A change to the thing with [id]. It is undone if the server refuses it. */
    fun change(name: String, id: String, change: Change, turn: String = id, failed: () -> Unit = {}, send: suspend () -> Unit) {
        begin(Item(id, name, null, Work({ change }, turn, false, failed) { send(); null }))
    }

    fun retry(item: Item) {
        Remembered.lift(item.work.layer)
        begin(Item(item.id, item.name, null, item.work))
    }

    fun discard(item: Item) {
        Remembered.lift(item.work.layer)
        _items.update { list -> list.filter { it.work !== item.work } }
        _version.update { it + 1 }
    }

    /** For signing out. */
    fun clear() {
        scope.coroutineContext.cancelChildren()
        turns.clear()
        _items.value = emptyList()
        _version.update { it + 1 }
    }

    private fun begin(item: Item) {
        val work = item.work
        work.layer.change = work.draw(item.id)
        Remembered.lay(work.layer)
        _items.update { list -> list.filter { it.work !== work } + item }
        _version.update { it + 1 }
        scope.launch {
            // Changes to one thing go in the order they were made, or an older one could land last.
            turns.getOrPut(work.turn ?: item.id) { Mutex() }.withLock {
                try {
                    work.send()?.let { work.layer.change = work.draw(it) }
                    Remembered.saved(work.layer)
                    _items.update { list -> list.filter { it.work !== work } }
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    if (!work.stays) Remembered.lift(work.layer)
                    _items.update { list -> list.map { if (it.work === work) Item(it.id, it.name, e.displayMessage(), work) else it } }
                    work.failed()
                }
                _version.update { it + 1 }
            }
        }
    }
}
