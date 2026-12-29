package dev.lesfric.feature.record

import dev.lesfric.core.network.api
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.ResponseBody
import retrofit2.Retrofit
import retrofit2.create
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query
import retrofit2.http.Streaming

@Serializable
data class NoteSummary(val id: String, val parentNoteId: String?, val title: String, val order: Double, val isFolder: Boolean = false, val goalIds: List<String> = emptyList(), val revise: Boolean? = null)

/** [blocks] stay as the editor's own JSON; only the editor and the preview look inside. */
@Serializable
data class Note(val id: String, val parentNoteId: String?, val title: String, val blocks: JsonArray, val revision: Int, val isFolder: Boolean = false, val goalIds: List<String> = emptyList())

@Serializable
data class GoalName(val id: String, val name: String, val parentGoalId: String? = null)

@Serializable
data class NoteVersion(val id: String, val title: String, val blocks: JsonArray, val savedAt: String)

@Serializable
data class NoteChange(
    val id: String,
    /** "new", "add", "correct" or "cards". */
    val type: String,
    val title: String,
    val parentNoteId: String? = null,
    val parentChangeId: String? = null,
    val sectionTitle: String? = null,
    val oldText: String? = null,
    val blocks: JsonArray,
    val cards: List<CardDraft> = emptyList(),
)

@Serializable
data class CardDraft(val type: String, val question: String, val answer: String, val options: List<String> = emptyList())

@Serializable
data class Days(val again: Int, val hard: Int, val good: Int)

@Serializable
data class SessionCard(
    val id: String,
    val type: String,
    val question: String,
    val answer: String,
    val options: List<String> = emptyList(),
    val noteId: String,
    val noteTitle: String,
    val days: Days,
)

@Serializable
data class CardSession(val cards: List<SessionCard>, val due: Int)

@Serializable
data class RevisionPage(val noteId: String, val title: String, val blocks: JsonArray)

@Serializable
data class Job(
    val id: String,
    val title: String,
    val targetNoteId: String? = null,
    /** "awaiting_reply", "review" or "applied". */
    val status: String,
    val prompt: String,
    val changes: List<NoteChange> = emptyList(),
)

@Serializable
data class Applied(val noteIds: List<String>, val skipped: Int)

@Serializable
data class Asset(val id: String)

private interface RecordApi {
    @GET("record/notes")
    suspend fun notes(): List<NoteSummary>

    @POST("record/notes")
    suspend fun createNote(@Body body: JsonObject): Note

    @GET("reflect/commit/goals")
    suspend fun goals(): List<GoalName>

    @POST("reflect/commit/goals")
    suspend fun createGoal(@Body body: JsonObject): GoalName

    @GET("record/notes/{id}")
    suspend fun note(@Path("id") id: String): Note

    @PATCH("record/notes/{id}")
    suspend fun patchNote(@Path("id") id: String, @Body body: JsonObject): Note

    @DELETE("record/notes/{id}")
    suspend fun deleteNote(@Path("id") id: String, @Query("strategy") strategy: String)

    @GET("record/notes/{id}/versions")
    suspend fun versions(@Path("id") id: String): List<NoteVersion>

    @Streaming
    @GET("record/notes/{id}/pdf")
    suspend fun pdf(@Path("id") id: String, @Query("children") children: Boolean): ResponseBody

    @POST("record/notes/{id}/assets")
    suspend fun addImage(@Path("id") noteId: String, @Body bytes: RequestBody): Asset

    @Streaming
    @GET("record/assets/{id}")
    suspend fun image(@Path("id") id: String): ResponseBody

    @GET("record/jobs")
    suspend fun jobs(): List<Job>

    @POST("record/jobs")
    suspend fun createJob(@Body body: JsonObject): Job

    @GET("record/jobs/{id}")
    suspend fun job(@Path("id") id: String): Job

    @POST("record/jobs/{id}/reply")
    suspend fun reply(@Path("id") id: String, @Body body: JsonObject): Job

    @POST("record/jobs/{id}/apply")
    suspend fun apply(@Path("id") id: String, @Body body: JsonObject): Applied

    @DELETE("record/jobs/{id}")
    suspend fun discard(@Path("id") id: String)

    @GET("record/cards/session")
    suspend fun cardSession(): CardSession

    @POST("record/cards/{id}/review")
    suspend fun reviewCard(@Path("id") id: String, @Body body: JsonObject)

    @PATCH("record/cards/{id}")
    suspend fun editCard(@Path("id") id: String, @Body body: JsonObject)

    @DELETE("record/cards/{id}")
    suspend fun deleteCard(@Path("id") id: String)

    @GET("record/notes/{id}/revision")
    suspend fun revisionPages(@Path("id") id: String): List<RevisionPage>
}

internal const val REVISE = "revise"

class RecordRepository(retrofit: Retrofit) {
    private val service = retrofit.create<RecordApi>()
    private val changes = MutableStateFlow(0)
    val revision = changes.asStateFlow()

    /** Outlives any screen, so a save started on the way out still finishes. */
    internal val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val savers = HashMap<String, NoteSaver>()
    private val documents = HashMap<String, DocumentSaver>()

    /** Something may have changed elsewhere; fetch again. */
    fun invalidate() = changes.update { it + 1 }

    private fun <T> T.changed(): T = also { changes.update { it + 1 } }

    suspend fun notes() = api { service.notes() }
    suspend fun goals() = api { service.goals() }
    suspend fun createGoal(name: String) = api { service.createGoal(buildJsonObject { put("name", name) }) }

    private val asked = MutableStateFlow<String?>(null)
    /** A note another screen wants shown, such as one linked from a goal. */
    val openRequest = asked.asStateFlow()
    fun requestOpen(id: String?) { asked.value = id }
    /** Asks for the revision session, from outside Record. */
    fun requestRevise() { asked.value = REVISE }
    suspend fun note(id: String) = api { service.note(id) }

    suspend fun createNote(parentNoteId: String?, folder: Boolean = false) =
        api { service.createNote(buildJsonObject { put("parentNoteId", JsonPrimitive(parentNoteId)); put("isFolder", folder) }) }.changed()

    suspend fun patch(id: String, body: JsonObject) = api { service.patchNote(id, body) }

    suspend fun move(id: String, parentNoteId: String?) {
        patch(id, buildJsonObject { put("parentNoteId", JsonPrimitive(parentNoteId)) }).changed()
    }

    suspend fun delete(id: String, strategy: String) {
        api { service.deleteNote(id, strategy) }
        savers.remove(id)
        changes.update { it + 1 }
    }

    suspend fun versions(id: String) = api { service.versions(id) }

    suspend fun pdf(id: String, children: Boolean): ByteArray =
        api { service.pdf(id, children).use { body -> withContext(Dispatchers.IO) { body.bytes() } } }

    suspend fun addImage(noteId: String, bytes: ByteArray, type: String) =
        api { service.addImage(noteId, bytes.toRequestBody(type.toMediaType())) }.id

    /** The bytes of a picture in a note, with its type. */
    suspend fun image(assetId: String): Pair<ByteArray, String> = api {
        service.image(assetId).use { body ->
            withContext(Dispatchers.IO) { body.bytes() } to (body.contentType()?.toString() ?: "image/png")
        }
    }

    suspend fun jobs() = api { service.jobs() }
    suspend fun job(id: String) = api { service.job(id) }

    suspend fun createJob(target: String?, startFrom: String, instruction: String, conversation: String) = api {
        service.createJob(buildJsonObject {
            put("targetNoteId", JsonPrimitive(target))
            put("startFrom", JsonPrimitive(startFrom.trim().ifEmpty { null }))
            put("instruction", JsonPrimitive(instruction.trim().ifEmpty { null }))
            put("conversation", JsonPrimitive(conversation.trim().ifEmpty { null }))
        })
    }.changed()

    suspend fun reply(jobId: String, reply: String) =
        api { service.reply(jobId, buildJsonObject { put("reply", reply) }) }.changed()

    suspend fun apply(jobId: String, accept: List<JsonElement>) =
        api { service.apply(jobId, buildJsonObject { put("accept", JsonArray(accept)) }) }.changed()

    suspend fun discard(jobId: String) {
        api { service.discard(jobId) }
        changes.update { it + 1 }
    }

    /** The note's saver. One with unsaved work is handed back, so leaving offline loses nothing. */
    internal fun saver(note: Note): NoteSaver =
        savers[note.id]?.takeIf { it.hasUnsaved } ?: NoteSaver(this, note).also { savers[note.id] = it }

    internal fun document(key: String, value: String): DocumentSaver =
        documents[key]?.takeIf { it.hasUnsaved } ?: DocumentSaver(this, value).also { documents[key] = it }

    internal fun forget(noteId: String) {
        savers.remove(noteId)
    }

    suspend fun cardSession() = api { service.cardSession() }
    suspend fun revisionPages(noteId: String) = api { service.revisionPages(noteId) }

    suspend fun reviewCard(id: String, rating: String) =
        api { service.reviewCard(id, buildJsonObject { put("rating", rating) }) }.changed()

    suspend fun editCard(id: String, question: String, answer: String) =
        api { service.editCard(id, buildJsonObject { put("question", question); put("answer", answer) }) }

    suspend fun deleteCard(id: String) = api { service.deleteCard(id) }.changed()

    suspend fun setRevise(noteId: String, on: Boolean) {
        patch(noteId, buildJsonObject { put("revise", on) }).changed()
    }

    suspend fun askQuestions(noteId: String) = api {
        service.createJob(buildJsonObject { put("targetNoteId", noteId); put("cardsOnly", true) })
    }.changed()

    internal fun titleSaved() {
        changes.update { it + 1 }
    }
}
