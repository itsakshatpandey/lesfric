package dev.lesfric.feature.reflect.commit.data

import dev.lesfric.core.network.api
import dev.lesfric.feature.reflect.commit.domain.Goal
import dev.lesfric.feature.reflect.commit.domain.GoalTree
import dev.lesfric.feature.reflect.commit.domain.Task
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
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
data class ScheduledInfo(val id: String, val name: String, val kind: String, val status: String, val goalId: String? = null, val goalName: String = "", val categoryId: String? = null)

@Serializable
data class Scheduled(val id: String, val date: String, val start: Int? = null, val end: Int? = null, val task: ScheduledInfo, val done: Boolean)

@Serializable
data class Deadline(val date: String, val task: ScheduledInfo)

@Serializable
data class Recurring(val date: String, val done: Boolean, val task: ScheduledInfo)

@Serializable
data class CalendarDays(val scheduled: List<Scheduled>, val deadlines: List<Deadline>, val recurring: List<Recurring>)

private const val S = "reflect/commit/schedule"

@Serializable
data class CompletionHistory(val scheduledDates: List<String>, val missedDates: List<String>)

private const val G = "reflect/commit/goals"
private const val T = "reflect/commit/tasks"

internal interface CommitService {
    @GET(T) suspend fun allTasks(@Query("open") open: Boolean?): List<Task>
    @POST(T) suspend fun createAnyTask(@Body body: JsonObject): Task
    @GET(S) suspend fun calendar(@Query("from") from: String, @Query("to") to: String): CalendarDays
    @POST(S) suspend fun schedule(@Body body: JsonObject): Scheduled
    @PATCH("$S/{id}") suspend fun reschedule(@Path("id") id: String, @Body body: JsonObject): Scheduled
    @DELETE("$S/{id}") suspend fun unschedule(@Path("id") id: String): Response<Unit>
    @GET(G) suspend fun listGoals(@Query("isRoot") isRoot: Boolean?): List<Goal>
    @GET("$G/{id}") suspend fun getGoal(@Path("id") id: String): Goal
    @GET("$G/{id}/tree?include=tasks") suspend fun getTree(@Path("id") id: String): GoalTree
    @POST(G) suspend fun createGoal(@Body body: JsonObject): Goal
    @PATCH("$G/{id}") suspend fun updateGoal(@Path("id") id: String, @Body body: JsonObject, @Query("onDeadlineConflict") onConflict: String): Goal
    @DELETE("$G/{id}") suspend fun deleteGoal(@Path("id") id: String, @Query("strategy") strategy: String): Response<Unit>
    @POST("$G/{id}/convert-to-task") suspend fun convertGoalToTask(@Path("id") id: String): Task
    @POST("$T/{id}/convert-to-goal") suspend fun convertTaskToGoal(@Path("id") id: String): Goal
    @POST("$G/{id}/tasks") suspend fun createTask(@Path("id") goalId: String, @Body body: JsonObject): Task
    @PATCH("$T/{id}") suspend fun updateTask(@Path("id") id: String, @Body body: JsonObject, @Query("onDeadlineConflict") onConflict: String): Task
    @DELETE("$T/{id}") suspend fun deleteTask(@Path("id") id: String): Response<Unit>
    @GET("$T/{id}/completions") suspend fun completions(@Path("id") id: String, @Query("from") from: String, @Query("to") to: String): CompletionHistory
    @POST("$T/{id}/completions") suspend fun complete(@Path("id") id: String, @Body body: JsonObject): Response<Unit>
    @DELETE("$T/{id}/completions/{date}") suspend fun uncomplete(@Path("id") id: String, @Path("date") date: String): Response<Unit>
}

/** Goals and tasks over the API. Every write bumps [revision], which makes open screens reload. */
class CommitRepository(retrofit: Retrofit) {
    private val service = retrofit.create(CommitService::class.java)
    private val _revision = MutableStateFlow(0)
    val revision: StateFlow<Int> = _revision.asStateFlow()

    /** Something outside Commit changed goals or tasks; reload what is on screen. */
    fun invalidate() = _revision.update { it + 1 }

    private suspend fun <T> write(call: suspend () -> T): T =
        api(call).also { _revision.update { it + 1 } }

    private suspend fun writeUnit(call: suspend () -> Response<Unit>) {
        write { call().also { if (!it.isSuccessful) throw retrofit2.HttpException(it) } }
    }

    private fun mode(clamp: Boolean) = if (clamp) "clamp" else "reject"

    suspend fun allTasks(open: Boolean?) = api { service.allTasks(open) }
    suspend fun createAnyTask(body: JsonObject) = write { service.createAnyTask(body) }
    suspend fun calendar(from: String, to: String) = api { service.calendar(from, to) }
    suspend fun schedule(body: JsonObject) = write { service.schedule(body) }
    suspend fun reschedule(id: String, body: JsonObject) = write { service.reschedule(id, body) }
    suspend fun unschedule(id: String) = writeUnit { service.unschedule(id) }
    suspend fun rootGoals() = api { service.listGoals(true) }
    suspend fun allGoals() = api { service.listGoals(null) }
    suspend fun goal(id: String) = api { service.getGoal(id) }
    suspend fun tree(id: String) = api { service.getTree(id) }
    suspend fun createGoal(body: JsonObject) = write { service.createGoal(body) }
    suspend fun updateGoal(id: String, body: JsonObject, clamp: Boolean = false) = write { service.updateGoal(id, body, mode(clamp)) }
    suspend fun deleteGoal(id: String, strategy: String) = writeUnit { service.deleteGoal(id, strategy) }

    suspend fun convertGoalToTask(id: String) = write { service.convertGoalToTask(id) }
    suspend fun convertTaskToGoal(id: String) = write { service.convertTaskToGoal(id) }

    suspend fun createTask(goalId: String, body: JsonObject) = write { service.createTask(goalId, body) }
    suspend fun updateTask(id: String, body: JsonObject, clamp: Boolean = false) = write { service.updateTask(id, body, mode(clamp)) }
    suspend fun deleteTask(id: String) = writeUnit { service.deleteTask(id) }
    suspend fun completions(taskId: String, from: String, to: String) = api { service.completions(taskId, from, to) }
    suspend fun setDone(taskId: String, date: String, done: Boolean) = writeUnit {
        if (done) service.complete(taskId, buildJsonObject { put("date", date) }) else service.uncomplete(taskId, date)
    }
}
