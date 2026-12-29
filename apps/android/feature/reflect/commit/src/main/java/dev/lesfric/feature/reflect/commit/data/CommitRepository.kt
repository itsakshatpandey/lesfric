package dev.lesfric.feature.reflect.commit.data

import dev.lesfric.core.network.changedFrom
import dev.lesfric.core.network.Unsaved
import dev.lesfric.core.network.draft
import dev.lesfric.core.network.id
import dev.lesfric.core.network.joins
import dev.lesfric.core.network.joinsField
import dev.lesfric.core.network.json
import dev.lesfric.core.network.newTask
import dev.lesfric.core.network.planned
import dev.lesfric.core.network.plus
import dev.lesfric.core.network.taskDone
import dev.lesfric.core.network.taskStatus
import dev.lesfric.core.network.text
import dev.lesfric.core.network.withFields
import dev.lesfric.core.network.without
import dev.lesfric.feature.reflect.commit.domain.Recurrence
import dev.lesfric.feature.reflect.commit.domain.Ref
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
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

    // From here on nothing waits: these show at once and are sent in the background, see [Unsaved].

    /** [body] is what the form would send, for a task on [goal] or on none. */
    fun addTaskSoon(goal: Ref?, body: JsonObject) {
        Unsaved.add(body.text("name").orEmpty(), { id -> newTask(draft(Task.serializer(), draftTask(id, goal, body))) }) {
            (if (goal == null) createAnyTask(body) else createTask(goal.id, body)).id
        }
    }

    /** Not for its goal or deadline, which the server can answer with a choice to make. */
    fun editTaskSoon(before: Task, body: JsonObject) {
        val sent = body.changedFrom(draft(Task.serializer(), before))
        if (sent.isEmpty()) return
        Unsaved.change(body.text("name") ?: before.name, before.id, withFields(before.id, sent)) { updateTask(before.id, sent) }
    }

    fun setCategorySoon(taskId: String, categoryId: String?) {
        val body = buildJsonObject { put("categoryId", JsonPrimitive(categoryId)) }
        Unsaved.change("Changing a task", taskId, withFields(taskId, body)) { updateTask(taskId, body) }
    }

    fun setStatusSoon(id: String, status: String) =
        Unsaved.change("Changing a task", id, taskStatus(id, status)) { updateTask(id, buildJsonObject { put("status", status) }) }

    fun setDoneSoon(id: String, date: String, today: String, done: Boolean) =
        Unsaved.change("Ticking off a task", id, taskDone(id, date, today, done)) { setDone(id, date, done) }

    fun deleteTaskSoon(id: String) = Unsaved.change("Deleting a task", id, without(id)) { deleteTask(id) }

    /** Puts [task] on a day, or a new one that is made first when there is a [body] for it. */
    fun scheduleSoon(task: Task?, body: JsonObject?, date: String, start: Int?, end: Int?) {
        val shown = task ?: draftTask("", null, body ?: return)
        // Kept, so that trying again doesn't make the task twice.
        var taskId = task?.id
        Unsaved.add(shown.name, { id ->
            val info = ScheduledInfo(shown.id, shown.name, shown.kind, shown.status, shown.goalId, shown.goalName, shown.categoryId)
            planned(draft(Scheduled.serializer(), Scheduled(id, date, start, end, info, false)))
        }) {
            val made = taskId ?: createAnyTask(body!!).id.also { taskId = it }
            schedule(buildJsonObject { put("taskId", made); putSpan(date, start, end) }).id
        }
    }

    fun moveSoon(item: Scheduled, date: String, start: Int?, end: Int?) {
        val moved = item.copy(date = date, start = start, end = end)
        Unsaved.change("Moving ${item.task.name}", item.id, planned(draft(Scheduled.serializer(), moved))) {
            reschedule(item.id, buildJsonObject { putSpan(date, start, end) })
        }
    }

    fun unscheduleSoon(id: String) = Unsaved.change("Taking a task off a day", id, without(id)) { unschedule(id) }

    fun addGoalSoon(body: JsonObject) {
        val parent = body.text("parentGoalId")
        val name = body.text("name").orEmpty()
        val deadline = body.text("deadline")
        val onPage = parent == null || body.text("isRoot") == "true"
        val pause = body.text("autoPauseMode") ?: "inherit"
        val days = body.text("autoPauseAfterDays")?.toIntOrNull()
        Unsaved.add(name, { id ->
            val goal = GoalTree(
                id, name, body.text("description"), onPage, body.text("isFocused") == "true", parent, body.text("categoryId"),
                deadline, "active", pause, days, deadline, false,
            )
            joins(draft(Goal.serializer(), goal.asGoal())) { it.path == G && (onPage || it["isRoot"] == null) } +
                joinsField(draft(GoalTree.serializer(), goal), "children", { parent != null && it.path.endsWith("/tree") }) { it.id == parent }
        }) { createGoal(body).id }
    }

    /** Not for its deadline or parent, which the server can answer with a choice to make. */
    fun editGoalSoon(before: Goal, body: JsonObject) {
        val sent = body.changedFrom(draft(Goal.serializer(), before), "autoPauseMode", "autoPauseAfterDays")
        Unsaved.change(body.text("name") ?: before.name, before.id, withFields(before.id, sent)) { updateGoal(before.id, sent) }
    }

    fun pinSoon(id: String, on: Boolean) {
        val body = buildJsonObject { put("isFocused", on) }
        Unsaved.change(if (on) "Pinning a goal" else "Unpinning a goal", id, withFields(id, body)) { updateGoal(id, body) }
    }

    /** Deletes [tree] with everything in it. */
    fun deleteGoalSoon(tree: GoalTree) {
        fun all(node: GoalTree): List<String> = listOf(node.id) + node.tasks.map { it.id } + node.children.flatMap(::all)
        Unsaved.change("Deleting ${tree.name}", tree.id, without(*all(tree).toTypedArray())) { deleteGoal(tree.id, "cascade") }
    }
}

private fun JsonObjectBuilder.putSpan(date: String, start: Int?, end: Int?) {
    put("date", date)
    put("start", JsonPrimitive(start))
    put("end", JsonPrimitive(end))
}

/** What a task looks like until the server has made it. */
private fun draftTask(id: String, goal: Ref?, body: JsonObject): Task {
    val recurring = body.text("kind") == "recurring"
    val deadline = body.text("deadline")
    return Task(
        id, goal?.id, goal?.name.orEmpty(), body.text("categoryId"), body.text("name").orEmpty(), body.text("description"),
        if (recurring) "recurring" else "one_off", "not_started",
        (body["recurrence"] as? JsonObject)?.let { json.decodeFromJsonElement(Recurrence.serializer(), it) },
        deadline = deadline, effectiveDeadline = deadline, isDoneToday = false.takeIf { recurring },
    )
}
