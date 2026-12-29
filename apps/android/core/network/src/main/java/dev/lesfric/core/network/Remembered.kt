package dev.lesfric.core.network

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asContextElement
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import okhttp3.Cache
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.io.IOException
import java.util.concurrent.atomic.AtomicLong

/** One [change] laid over what the server said, until the server says it itself. */
internal class Layer(@Volatile var change: Change) {
    /** When the server had it, on [Remembered]'s clock. Null until then. */
    @Volatile var savedAt: Long? = null
}

/**
 * The last answer to every read, so that a screen can show it while it asks again, also right
 * after the app starts. What was done since is laid over those answers: see [Unsaved].
 */
object Remembered {
    private const val MAX = 10_000_000
    private const val MAX_KEPT = 4_000_000
    private const val MAX_KEPT_ONE = 400_000
    private const val LATE_MS = 60_000L
    private const val HTTP_BYTES = 5_000_000L
    private val JSON_TYPE = "application/json".toMediaType()

    private class Answer(val text: String, val asked: Long)

    private val lock = Any()
    /** Counts up with every read and save, to tell which came first. */
    private val clock = AtomicLong()
    private val answers = LinkedHashMap<String, Pair<Read, Answer>>(64, 0.75f, true)
    @Volatile private var layers: List<Layer> = emptyList()
    private var owner: String? = null
    private var file: File? = null
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var writing: Job? = null

    private val _asking = MutableStateFlow(0)
    /** How many reads and writes the server is answering now. */
    val asking: StateFlow<Int> = _asking.asStateFlow()

    /** What OkHttp keeps to ask "has this changed?" with. */
    @Volatile internal var http: Cache? = null
        private set

    /** Where to keep the answers between starts. Call it before the first client is made. */
    fun keepIn(file: File) {
        this.file = file
        if (http == null) http = Cache(File(file.path + ".http"), HTTP_BYTES)
    }

    /** Takes up what was kept for this account. Another's is thrown away. */
    suspend fun openFor(user: String) = withContext(Dispatchers.IO) {
        synchronized(lock) {
            if (owner == user) return@withContext
            answers.clear()
            layers = emptyList()
            owner = user
            try {
                val from = file?.takeIf { it.exists() } ?: return@withContext
                DataInputStream(from.inputStream().buffered()).use { input ->
                    if (input.readUTF() != user) return@use
                    repeat(input.readInt()) {
                        val path = input.readUTF()
                        val query = (0 until input.readInt()).associate { input.readUTF() to input.readUTF() }
                        val bytes = ByteArray(input.readInt()).also(input::readFully)
                        val read = Read(path, query)
                        answers[read.key] = read to Answer(String(bytes), 0)
                    }
                }
            } catch (_: Exception) {
                // Written halfway, or by another version. Everything is asked for again.
                answers.clear()
            }
        }
    }

    /** Nothing may stay behind when someone signs out. */
    fun forget() = synchronized(lock) {
        writing?.cancel()
        answers.clear()
        layers = emptyList()
        owner = null
        file?.delete()
        try {
            http?.evictAll()
        } catch (_: IOException) {
            // It is only asked with a token, and the server answers for whoever holds it.
        }
        Unit
    }

    private fun keepSoon() {
        writing?.cancel()
        writing = scope.launch {
            delay(5_000)
            val (user, kept) = synchronized(lock) {
                var room = MAX_KEPT
                // The most recently used are at the end.
                owner to answers.values.reversed().filter { (_, a) -> a.text.length <= MAX_KEPT_ONE }
                    .takeWhile { (_, a) -> (room - a.text.length).also { room = it } >= 0 }.reversed()
            }
            val to = file
            if (user == null || to == null) return@launch
            try {
                val part = File(to.path + ".part")
                DataOutputStream(part.outputStream().buffered()).use { out ->
                    out.writeUTF(user)
                    out.writeInt(kept.size)
                    for ((read, answer) in kept) {
                        out.writeUTF(read.path)
                        out.writeInt(read.query.size)
                        read.query.forEach { (k, v) -> out.writeUTF(k); out.writeUTF(v.orEmpty()) }
                        val bytes = answer.text.toByteArray()
                        out.writeInt(bytes.size)
                        out.write(bytes)
                    }
                }
                synchronized(lock) { if (owner == user) part.renameTo(to) else part.delete() }
            } catch (_: IOException) {
                // No room. It is only a copy.
            }
        }
    }

    /** [text] with everything laid over it that it doesn't have yet. */
    private fun over(read: Read, text: String, asked: Long, saved: Boolean = false): String {
        val due = layers.filter { l -> l.savedAt.let { if (it == null) !saved else asked < it } }
        // Past the first one that fits, a later one may be about what that brought in.
        val first = due.indexOfFirst { it.change.touches(read, text) }
        if (first < 0) return text
        return try {
            due.drop(first).fold(json.parseToJsonElement(text)) { body: JsonElement, l -> l.change.apply(read, body) }.toString()
        } catch (_: Exception) {
            text
        }
    }

    private fun recall(read: Read): String? {
        val answer = synchronized(lock) { answers[read.key] }?.second ?: return null
        return over(read, answer.text, answer.asked)
    }

    private fun keep(read: Read, text: String, asked: Long, user: String?) {
        val answer = Answer(over(read, text, asked, saved = true), asked)
        synchronized(lock) {
            if (owner != user) return
            val before = answers[read.key]?.second
            // One that was asked for later but came sooner stays.
            if (before != null && before.asked > asked) return
            answers[read.key] = read to answer
            var size = answers.values.sumOf { it.second.text.length }
            val oldest = answers.entries.iterator()
            while (size > MAX && oldest.hasNext()) {
                size -= oldest.next().value.second.text.length
                oldest.remove()
            }
            if (user != null && before?.text != answer.text) keepSoon()
        }
    }

    internal fun lay(layer: Layer) = synchronized(lock) { layers = layers + layer }

    internal fun lift(layer: Layer) = synchronized(lock) { layers = layers - layer }

    /** The server has it: reads from here on tell it by themselves. */
    internal fun saved(layer: Layer) {
        layer.savedAt = clock.incrementAndGet()
        scope.launch {
            // A read that was on its way while this was saved can still come in without it.
            delay(LATE_MS)
            synchronized(lock) {
                for ((key, pair) in answers.entries.map { it.key to it.value }) {
                    val (read, answer) = pair
                    val text = over(read, answer.text, answer.asked, saved = true)
                    if (text != answer.text) answers[key] = read to Answer(text, answer.asked)
                }
                layers = layers - layer
                keepSoon()
            }
        }
    }

    /** Set while the reads being started may only be answered from here. */
    private val only = ThreadLocal<Boolean?>()
    internal object Only
    private class NothingYet : IOException("Not read before")

    /** Whether this is running in [remembered]. For anything that keeps answers of its own. */
    val isOn: Boolean get() = only.get() == true

    internal fun mark(request: Request): Request =
        if (isOn) request.newBuilder().tag(Only::class.java, Only).build() else request

    /** What [fetch] comes to without asking the server, or null if part of it was never read. */
    suspend fun <T> recall(fetch: suspend () -> T): T? = try {
        withContext(only.asContextElement(true)) { fetch() }
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        null
    }

    internal val interceptor = Interceptor { chain ->
        val request = chain.request()
        val read = if (request.method == "GET") Read.of(request.url) else null
        val recalling = request.tag(Only::class.java) != null
        // Nothing can be asked about a thing the server doesn't have.
        if (request.url.pathSegments.any(::isNew) || request.url.query?.contains(NEW) == true) throw NothingYet()
        if (read == null) {
            if (recalling) throw NothingYet()
            val shows = "/reflect/" in request.url.encodedPath && request.method != "GET"
            return@Interceptor if (shows) counted { chain.proceed(request) } else chain.proceed(request)
        }
        if (recalling) {
            val text = recall(read) ?: throw NothingYet()
            return@Interceptor Response.Builder().request(request).protocol(Protocol.HTTP_1_1).code(200).message("")
                .body(text.toResponseBody(JSON_TYPE)).build()
        }
        val user = synchronized(lock) { owner }
        val asked = clock.incrementAndGet()
        counted {
            val response = chain.proceed(request)
            if (!response.isSuccessful) return@Interceptor response
            val text = response.body?.string().orEmpty()
            keep(read, text, asked, user)
            response.newBuilder().body(over(read, text, asked).toResponseBody(JSON_TYPE)).build()
        }
    }

    private inline fun counted(call: () -> Response): Response {
        _asking.update { it + 1 }
        try {
            return call()
        } finally {
            _asking.update { it - 1 }
        }
    }
}

/**
 * Keeps a screen up to date with [fetch]: first what is remembered, then what the server says,
 * and again whenever something is done that isn't saved yet. Runs for as long as it is shown.
 * With [fresh] only the server will do: for a form that would save an old copy over a newer one.
 */
suspend fun <T> keepShowing(fetch: suspend () -> T, show: (T) -> Unit, failed: (String?) -> Unit, fresh: Boolean = false): Unit = coroutineScope {
    // In turn, so that an older copy never lands on top of a newer one.
    val turn = Mutex()
    if (!fresh) launch {
        Unsaved.version.collect {
            turn.withLock { Remembered.recall(fetch)?.let(show) }
        }
    }
    try {
        val answer = fetch()
        turn.withLock { show(if (fresh) answer else Remembered.recall(fetch) ?: answer) }
        failed(null)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        failed(e.displayMessage())
    }
}
