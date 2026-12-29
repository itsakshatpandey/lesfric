package dev.lesfric.feature.reflect.capture.data

import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.async
import dev.lesfric.core.network.api
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import retrofit2.HttpException
import retrofit2.Response
import retrofit2.Retrofit
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Query

@Serializable
data class FeelingType(val id: String, val name: String, val color: String, val tone: Int)

@Serializable
data class Feeling(
    val id: String,
    val feelingTypeId: String,
    val note: String? = null,
    val personIds: List<String> = emptyList(),
    val at: String,
    val moment: String = "day",
    val eventIds: List<String> = emptyList(),
    val interactionIds: List<String> = emptyList(),
    val outcome: String? = null,
)

@Serializable
data class Thought(
    val id: String,
    val text: String,
    val personIds: List<String> = emptyList(),
    val at: String,
    val moment: String = "day",
    val eventIds: List<String> = emptyList(),
    val interactionIds: List<String> = emptyList(),
    /** Something to do, not only to remember. */
    val actionable: Boolean = false,
    val doneAt: String? = null,
    /** The task it was turned into, if it was. */
    val taskId: String? = null,
)

@Serializable
data class MadeTask(val id: String)

@Serializable
data class Event(val id: String, val description: String, val at: String)

@Serializable
/** [text] is what was written; [body] is the page as it reads, with its time entries filled in. */
data class Journal(val id: String, val categoryId: String, val date: String, val text: String, val body: String = text)

@Serializable
data class Plan(val id: String, val date: String, val text: String)

@Serializable
data class ProgressNote(val id: String, val date: String, val text: String, val goalIds: List<String> = emptyList())

/** A category or a goal, as much of it as Capture shows. */
@Serializable
data class Named(val id: String, val name: String, val archived: Boolean = false)

private const val C = "reflect/capture"

internal interface CaptureService {
    @GET("$C/feeling-types") suspend fun feelingTypes(): List<FeelingType>
    @POST("$C/feeling-types") suspend fun createFeelingType(@Body body: JsonObject): FeelingType
    @PATCH("$C/feeling-types/{id}") suspend fun updateFeelingType(@Path("id") id: String, @Body body: JsonObject): FeelingType
    @DELETE("$C/feeling-types/{id}") suspend fun deleteFeelingType(@Path("id") id: String): Response<Unit>

    @GET("$C/feelings") suspend fun feelings(
        @Query("personId") personId: String?, @Query("from") from: String?, @Query("to") to: String?,
    ): List<Feeling>
    @POST("$C/feelings") suspend fun createFeeling(@Body body: JsonObject): Feeling
    @PATCH("$C/feelings/{id}") suspend fun updateFeeling(@Path("id") id: String, @Body body: JsonObject): Feeling
    @DELETE("$C/feelings/{id}") suspend fun deleteFeeling(@Path("id") id: String): Response<Unit>

    @GET("$C/thoughts") suspend fun thoughts(
        @Query("personId") personId: String?, @Query("from") from: String?, @Query("to") to: String?,
    ): List<Thought>

    @GET("$C/thoughts?actionable=true") suspend fun actionable(): List<Thought>
    @POST("reflect/commit/tasks") suspend fun createTask(@Body body: JsonObject): MadeTask

    @GET("$C/events") suspend fun events(@Query("from") from: String, @Query("to") to: String): List<Event>
    @POST("$C/events") suspend fun createEvent(@Body body: JsonObject): Event
    @PATCH("$C/events/{id}") suspend fun updateEvent(@Path("id") id: String, @Body body: JsonObject): Event
    @DELETE("$C/events/{id}") suspend fun deleteEvent(@Path("id") id: String): Response<Unit>

    @GET("$C/journals") suspend fun journals(@Query("from") from: String, @Query("to") to: String): List<Journal>
    @PUT("$C/journals/{category}/{date}") suspend fun putJournal(@Path("category") category: String, @Path("date") date: String, @Body body: JsonObject): Journal
    @DELETE("$C/journals/{category}/{date}") suspend fun deleteJournal(@Path("category") category: String, @Path("date") date: String): Response<Unit>

    @GET("$C/plans") suspend fun plans(@Query("from") from: String, @Query("to") to: String): List<Plan>
    @PUT("$C/plans/{date}") suspend fun putPlan(@Path("date") date: String, @Body body: JsonObject): Plan
    @DELETE("$C/plans/{date}") suspend fun deletePlan(@Path("date") date: String): Response<Unit>

    @GET("$C/progress") suspend fun progress(@Query("from") from: String, @Query("to") to: String): List<ProgressNote>
    @POST("$C/progress") suspend fun createProgress(@Body body: JsonObject): ProgressNote
    @PATCH("$C/progress/{id}") suspend fun updateProgress(@Path("id") id: String, @Body body: JsonObject): ProgressNote
    @DELETE("$C/progress/{id}") suspend fun deleteProgress(@Path("id") id: String): Response<Unit>

    @GET("reflect/chronicle/categories") suspend fun categories(): List<Named>
    @GET("reflect/commit/goals") suspend fun goals(): List<Named>
    @POST("$C/thoughts") suspend fun createThought(@Body body: JsonObject): Thought
    @PATCH("$C/thoughts/{id}") suspend fun updateThought(@Path("id") id: String, @Body body: JsonObject): Thought
    @DELETE("$C/thoughts/{id}") suspend fun deleteThought(@Path("id") id: String): Response<Unit>
}

/** Feelings and thoughts over the API. Every write bumps [revision] and calls [onWrite]. */
class CaptureRepository(retrofit: Retrofit, private val onWrite: () -> Unit = {}) {
    private val service = retrofit.create(CaptureService::class.java)
    private val _revision = MutableStateFlow(0)
    val revision: StateFlow<Int> = _revision.asStateFlow()

    fun invalidate() = _revision.update { it + 1 }

    private suspend fun <T> write(call: suspend () -> T): T {
        val result = api(call)
        invalidate()
        onWrite()
        return result
    }

    private suspend fun writeUnit(call: suspend () -> Response<Unit>) {
        write { call().also { if (!it.isSuccessful) throw HttpException(it) } }
    }

    suspend fun feelingTypes() = api { service.feelingTypes() }
    /** Creates a feeling type, or changes the one with [id]. */
    suspend fun saveFeelingType(id: String?, body: JsonObject) =
        write { if (id == null) service.createFeelingType(body) else service.updateFeelingType(id, body) }
    suspend fun deleteFeelingType(id: String) = writeUnit { service.deleteFeelingType(id) }

    private val linkedLock = Mutex()
    private var linked: Triple<Int, Long, Pair<List<Feeling>, List<Thought>>>? = null

    /**
     * Every feeling and thought, to show under events and interactions. A list asks once per
     * row, all at the same time, so an answer a moment old is shared between them.
     */
    suspend fun everything(): Pair<List<Feeling>, List<Thought>> = linkedLock.withLock {
        val now = System.currentTimeMillis()
        linked?.takeIf { it.first == revision.value && now - it.second < 2_000 }?.third
            // Asked for together, so that they travel in one request.
            ?: coroutineScope {
                val feelings = async { api { service.feelings(null, null, null) } }
                val thoughts = async { api { service.thoughts(null, null, null) } }
                feelings.await() to thoughts.await()
            }.also { linked = Triple(revision.value, now, it) }
    }

    suspend fun feelings(personId: String) = api { service.feelings(personId, null, null) }
    suspend fun feelingsIn(from: String, to: String) = api { service.feelings(null, from, to) }
    suspend fun thoughtsIn(from: String, to: String) = api { service.thoughts(null, from, to) }

    suspend fun events(from: String, to: String) = api { service.events(from, to) }
    suspend fun saveEvent(id: String?, body: JsonObject) =
        write { if (id == null) service.createEvent(body) else service.updateEvent(id, body) }
    suspend fun deleteEvent(id: String) = writeUnit { service.deleteEvent(id) }

    suspend fun journals(from: String, to: String) = api { service.journals(from, to) }
    suspend fun saveJournal(categoryId: String, date: String, text: String) =
        write { service.putJournal(categoryId, date, buildJsonObject { put("text", text) }) }
    suspend fun deleteJournal(categoryId: String, date: String) = writeUnit { service.deleteJournal(categoryId, date) }

    suspend fun plans(from: String, to: String) = api { service.plans(from, to) }
    suspend fun savePlan(date: String, text: String) =
        write { service.putPlan(date, buildJsonObject { put("text", text) }) }
    suspend fun deletePlan(date: String) = writeUnit { service.deletePlan(date) }

    suspend fun progress(from: String, to: String) = api { service.progress(from, to) }
    suspend fun saveProgress(id: String?, body: JsonObject) =
        write { if (id == null) service.createProgress(body) else service.updateProgress(id, body) }
    suspend fun deleteProgress(id: String) = writeUnit { service.deleteProgress(id) }

    suspend fun categories() = api { service.categories() }
    suspend fun goals() = api { service.goals() }
    suspend fun saveFeeling(id: String?, body: JsonObject) =
        write { if (id == null) service.createFeeling(body) else service.updateFeeling(id, body) }
    suspend fun deleteFeeling(id: String) = writeUnit { service.deleteFeeling(id) }

    suspend fun thoughts(personId: String) = api { service.thoughts(personId, null, null) }
    suspend fun saveThought(id: String?, body: JsonObject) =
        write { if (id == null) service.createThought(body) else service.updateThought(id, body) }
    suspend fun deleteThought(id: String) = writeUnit { service.deleteThought(id) }

    suspend fun actionable() = api { service.actionable() }
    suspend fun setThoughtDone(id: String, done: Boolean) =
        write { service.updateThought(id, buildJsonObject { put("done", done) }) }
    suspend fun markActionable(id: String) =
        write { service.updateThought(id, buildJsonObject { put("actionable", true) }) }
    /** Turns a thought into a task, so that time can be tracked on it. */
    suspend fun makeTask(thought: Thought) = write {
        val name = thought.text.trim().lineSequence().first().take(200)
        val task = service.createTask(buildJsonObject { put("kind", "one_off"); put("name", name) })
        service.updateThought(thought.id, buildJsonObject { put("actionable", true); put("taskId", task.id) })
    }
}
