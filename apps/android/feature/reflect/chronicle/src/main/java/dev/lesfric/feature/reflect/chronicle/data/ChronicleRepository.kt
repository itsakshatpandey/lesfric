package dev.lesfric.feature.reflect.chronicle.data

import dev.lesfric.core.network.api
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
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
import retrofit2.http.Path
import retrofit2.http.Query

@Serializable
data class Category(val id: String, val name: String, val color: String, val archived: Boolean, val autoJournal: Boolean = false, val leisure: Boolean = false)

@Serializable
data class TaskTotal(val taskId: String, val minutes: Int)

@Serializable
data class EntryTask(val id: String, val name: String, val goalId: String?, val goalName: String, val status: String)

@Serializable
data class Entry(
    val id: String,
    val title: String? = null,
    val description: String? = null,
    /** 0 to 100: the share not lost to distractions. Null if it wasn't measured. */
    val focus: Int? = null,
    val start: String,
    /** Null while the timer is running. */
    val end: String? = null,
    val task: EntryTask? = null,
    val categoryId: String? = null,
    val overlaps: Boolean = false,
    val personIds: List<String> = emptyList(),
    val medium: String? = null,
    val initiatedBy: List<String> = emptyList(),
    val topic: String? = null,
    val reason: String? = null,
)

@Serializable
data class TimerResponse(val entry: Entry? = null)

@Serializable
data class OpenTask(val id: String, val name: String, val goalName: String)

@Serializable
data class GoalOption(val id: String, val name: String, val parentGoalId: String? = null, val categoryId: String? = null)

@Serializable
data class ResolveResult(val undoId: String? = null, val trimmed: Int, val split: Int, val deleted: Int)

@Serializable
data class StatPoint(val label: String, val minutes: Int)

@Serializable
data class StatSlice(val id: String, val name: String, val minutes: Int)

@Serializable
data class GoalStats(val totalMinutes: Int, val series: List<StatPoint>, val breakdown: List<StatSlice>)

private const val H = "reflect/chronicle"

internal interface ChronicleService {
    @GET("$H/categories") suspend fun categories(): List<Category>
    @POST("$H/categories") suspend fun createCategory(@Body body: JsonObject): Category
    @PATCH("$H/categories/{id}") suspend fun updateCategory(@Path("id") id: String, @Body body: JsonObject): Category
    @DELETE("$H/categories/{id}") suspend fun deleteCategory(@Path("id") id: String): Response<Unit>

    @GET("$H/entries") suspend fun entries(@Query("from") from: String, @Query("to") to: String): List<Entry>
    @POST("$H/entries") suspend fun createEntry(@Body body: JsonObject): Entry
    @PATCH("$H/entries/{id}") suspend fun updateEntry(@Path("id") id: String, @Body body: JsonObject): Entry
    @DELETE("$H/entries/{id}") suspend fun deleteEntry(@Path("id") id: String): Response<Unit>
    @POST("$H/entries/{id}/split") suspend fun splitEntry(@Path("id") id: String, @Body body: JsonObject): List<Entry>
    @POST("$H/entries/{id}/resolve-overlaps") suspend fun resolveOverlaps(@Path("id") id: String): ResolveResult
    @POST("$H/overlap-undos/{id}") suspend fun undo(@Path("id") id: String): Response<Unit>

    @GET("$H/timer") suspend fun timer(): TimerResponse
    @POST("$H/timer") suspend fun startTimer(@Body body: JsonObject): Entry
    @POST("$H/timer/stop") suspend fun stopTimer(@Body body: JsonObject): Entry
    @DELETE("$H/timer") suspend fun discardTimer(): Response<Unit>

    @GET("$H/task-totals") suspend fun taskTotals(): List<TaskTotal>
    @GET("$H/goals/{id}/stats") suspend fun goalStats(@Path("id") id: String, @Query("range") range: String): GoalStats

    @GET("reflect/commit/tasks?open=true") suspend fun openTasks(): List<OpenTask>
    @GET("reflect/commit/goals") suspend fun goals(): List<GoalOption>
    @POST("reflect/commit/goals") suspend fun createGoal(@Body body: JsonObject): GoalOption
    @PATCH("reflect/commit/goals/{id}") suspend fun patchGoal(@Path("id") id: String, @Body body: JsonObject): GoalOption
}

/**
 * Time tracking over the API. Every write bumps [revision], which makes open screens reload,
 * and calls [onWrite], because a write here can also change tasks and goals.
 */
class ChronicleRepository(retrofit: Retrofit, private val onWrite: () -> Unit = {}) {
    private val service = retrofit.create(ChronicleService::class.java)
    private val _revision = MutableStateFlow(0)
    val revision: StateFlow<Int> = _revision.asStateFlow()

    private val _timer = MutableStateFlow<Entry?>(null)
    /** The running timer as of the last [refreshTimer] or write. */
    val timer: StateFlow<Entry?> = _timer.asStateFlow()

    /** Something outside Chronicle changed; reload what is on screen. */
    fun invalidate() = _revision.update { it + 1 }

    suspend fun refreshTimer(): Entry? = api { service.timer() }.entry.also { _timer.value = it }

    fun clearTimer() {
        _timer.value = null
    }

    private suspend fun <T> write(call: suspend () -> T): T {
        val result = api(call)
        invalidate()
        onWrite()
        return result
    }

    private suspend fun writeUnit(call: suspend () -> Response<Unit>) {
        write { call().also { if (!it.isSuccessful) throw HttpException(it) } }
    }

    suspend fun categories() = api { service.categories() }
    suspend fun createCategory(name: String, color: String, autoJournal: Boolean = false, leisure: Boolean = false) =
        write {
            service.createCategory(
                buildJsonObject { put("name", name); put("color", color); put("autoJournal", autoJournal); put("leisure", leisure) },
            )
        }
    suspend fun updateCategory(id: String, patch: JsonObject) = write { service.updateCategory(id, patch) }
    suspend fun deleteCategory(id: String) = writeUnit { service.deleteCategory(id) }

    suspend fun entries(from: String, to: String) = api { service.entries(from, to) }
    suspend fun createEntry(body: JsonObject) = write { service.createEntry(body) }
    suspend fun updateEntry(id: String, body: JsonObject) = write { service.updateEntry(id, body) }
        .also { if (it.end == null) _timer.value = it }
    suspend fun deleteEntry(id: String) = writeUnit { service.deleteEntry(id) }
    /** Cuts an entry in two. If it was running, the second half is the timer from now on. */
    suspend fun splitEntry(id: String, at: String) {
        val parts = write { service.splitEntry(id, buildJsonObject { put("at", at) }) }
        parts.firstOrNull { it.end == null }?.let { _timer.value = it }
    }
    suspend fun resolveOverlaps(id: String) = write { service.resolveOverlaps(id) }
    suspend fun undo(id: String) = writeUnit { service.undo(id) }

    suspend fun startTimer(body: JsonObject) = write { service.startTimer(body) }.also { _timer.value = it }
    suspend fun stopTimer(body: JsonObject = JsonObject(emptyMap())) =
        write { service.stopTimer(body) }.also { _timer.value = null }
    suspend fun discardTimer() {
        writeUnit { service.discardTimer() }
        _timer.value = null
    }

    suspend fun taskTotals() = api { service.taskTotals() }
    suspend fun goalStats(goalId: String, range: String) = api { service.goalStats(goalId, range) }
    suspend fun openTasks() = api { service.openTasks() }
    suspend fun goals() = api { service.goals() }
    suspend fun createGoal(name: String) = write { service.createGoal(buildJsonObject { put("name", name) }) }
    /** Sets the category of a goal and everything below it. */
    suspend fun setGoalCategory(goalId: String, categoryId: String?) {
        write { service.patchGoal(goalId, buildJsonObject { put("categoryId", JsonPrimitive(categoryId)) }) }
    }
}
