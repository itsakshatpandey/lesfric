package dev.lesfric.feature.reflect.day

import dev.lesfric.core.network.Dates
import dev.lesfric.core.network.api
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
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
import java.time.ZoneId

@Serializable
internal data class EntryTask(
    val id: String,
    val name: String,
    val goalId: String? = null,
    val goalName: String = "",
    val shareCategoryId: String? = null,
    val share: Double = 1.0,
)

@Serializable
internal data class Entry(
    val focus: Int? = null,
    val id: String,
    val title: String? = null,
    val start: String,
    val end: String? = null,
    val task: EntryTask? = null,
    val categoryId: String? = null,
    val personIds: List<String> = emptyList(),
    /** Every linked task, [task] being the first. The entry's time is shared between them. */
    val tasks: List<EntryTask> = listOfNotNull(task),
    /** The part of the time that counts, once the entry has been split between its tasks. */
    val weight: Double = 1.0,
)

/**
 * The entry as one part per task, each with its task, the category that part goes to, and its
 * [Entry.weight] of the time. An entry on one task or none is its own only part.
 */
internal fun Entry.shares(): List<Entry> =
    if (tasks.size <= 1) listOf(this)
    else tasks.map { copy(task = it, tasks = listOf(it), categoryId = it.shareCategoryId, weight = weight * it.share) }


@Serializable
internal data class Feeling(
    val id: String,
    val feelingTypeId: String,
    val note: String? = null,
    val at: String,
    val moment: String = "day",
    val outcome: String? = null,
    /** The time of day is not known: [at] holds a stand-in. */
    val untimed: Boolean = false,
)

@Serializable
internal data class FeelingType(val id: String, val name: String, val color: String, val tone: Int)

@Serializable
internal data class Thought(val id: String, val text: String, val at: String, val moment: String = "day", val actionable: Boolean = false, val doneAt: String? = null)

@Serializable
internal data class Event(val id: String, val description: String, val at: String)

@Serializable
internal data class Journal(val id: String, val categoryId: String, val date: String, val text: String, val body: String = text)

@Serializable
internal data class Plan(val id: String, val date: String, val text: String)

@Serializable
internal data class Progress(val id: String, val date: String, val text: String)

@Serializable
internal data class Interaction(
    val kind: String,
    val id: String,
    val personIds: List<String> = emptyList(),
    val date: String? = null,
    val start: String? = null,
    val summary: String? = null,
    val topic: String? = null,
)

@Serializable
internal data class Named(val id: String, val name: String, val archived: Boolean = false, val leisure: Boolean = false)

@Serializable
internal data class Goal(val id: String, val name: String, val parentGoalId: String? = null, val priority: Double = 0.0, val status: String)

@Serializable
internal data class Task(
    val id: String,
    val name: String,
    val kind: String,
    val status: String,
    val goalId: String? = null,
    val goalName: String = "",
    val completedAt: String? = null,
    val effectiveDeadline: String? = null,
    val description: String? = null,
)

@Serializable
internal data class TaskInfo(val id: String, val name: String, val kind: String, val status: String, val goalName: String = "")

@Serializable
internal data class Scheduled(val id: String, val date: String, val start: Int? = null, val end: Int? = null, val task: TaskInfo, val done: Boolean)

@Serializable
internal data class Recurring(val date: String, val done: Boolean, val task: TaskInfo)

@Serializable
internal data class Calendar(val scheduled: List<Scheduled>, val recurring: List<Recurring>)

@Serializable
internal data class Earlier(val months: Int, val date: String, val lines: List<String>)

@Serializable
internal data class Worry(val id: String, val at: String, val name: String, val note: String)

private const val R = "reflect"

internal interface DayService {
    @GET("$R/chronicle/entries") suspend fun entries(@Query("from") from: String, @Query("to") to: String): List<Entry>
    @GET("$R/chronicle/categories") suspend fun categories(): List<Named>
    @GET("$R/capture/feelings") suspend fun feelings(@Query("from") from: String, @Query("to") to: String): List<Feeling>
    @PATCH("$R/capture/feelings/{id}") suspend fun patchFeeling(@Path("id") id: String, @Body body: JsonObject): Feeling
    @GET("$R/capture/on-this-day") suspend fun onThisDay(@Query("date") date: String): List<Earlier>
    @GET("$R/capture/worries") suspend fun worries(): List<Worry>
    @GET("$R/capture/feeling-types") suspend fun feelingTypes(): List<FeelingType>
    @GET("$R/capture/thoughts") suspend fun thoughts(@Query("from") from: String, @Query("to") to: String): List<Thought>
    @GET("$R/capture/events") suspend fun events(@Query("from") from: String, @Query("to") to: String): List<Event>
    @GET("$R/capture/journals") suspend fun journals(@Query("from") from: String, @Query("to") to: String): List<Journal>
    @GET("$R/capture/plans") suspend fun plans(@Query("from") from: String, @Query("to") to: String): List<Plan>
    @GET("$R/capture/progress") suspend fun progress(@Query("from") from: String, @Query("to") to: String): List<Progress>
    @GET("$R/connect/interactions") suspend fun interactions(@Query("from") from: String, @Query("to") to: String): List<Interaction>
    @GET("$R/connect/people") suspend fun people(): List<Named>
    @GET("$R/commit/goals") suspend fun goals(): List<Goal>
    @GET("$R/commit/tasks") suspend fun tasks(@Query("open") open: Boolean?, @Query("completedOn") completedOn: String?): List<Task>
    @GET("$R/commit/schedule") suspend fun calendar(@Query("from") from: String, @Query("to") to: String): Calendar
    @POST("$R/commit/schedule") suspend fun schedule(@Body body: JsonObject): Response<Unit>
    @DELETE("$R/commit/schedule/{id}") suspend fun unschedule(@Path("id") id: String): Response<Unit>
    @PATCH("$R/capture/thoughts/{id}") suspend fun patchThought(@Path("id") id: String, @Body body: JsonObject): Thought
    @POST("$R/commit/tasks") suspend fun createTask(@Body body: JsonObject): Task
    @PATCH("$R/commit/tasks/{id}") suspend fun patchTask(@Path("id") id: String, @Body body: JsonObject): Task
    @POST("$R/commit/tasks/{id}/completions") suspend fun complete(@Path("id") id: String, @Body body: JsonObject): Response<Unit>
    @DELETE("$R/commit/tasks/{id}/completions/{date}") suspend fun uncomplete(@Path("id") id: String, @Path("date") date: String): Response<Unit>
    @PATCH("$R/commit/goals/{id}") suspend fun patchGoal(@Path("id") id: String, @Body body: JsonObject): Goal
    @GET("$R/review/week/{date}") suspend fun week(@Path("date") date: String): WeekReview
    @PUT("$R/review/aims/{goalId}/{week}") suspend fun setAim(@Path("goalId") goalId: String, @Path("week") week: String, @Body body: JsonObject): Response<Unit>
    @GET("$R/review/plans") suspend fun ifThens(): List<IfThen>
    @POST("$R/review/plans") suspend fun addPlan(@Body body: JsonObject): Response<Unit>
    @PUT("$R/review/plans/{id}") suspend fun changePlan(@Path("id") id: String, @Body body: JsonObject): Response<Unit>
    @DELETE("$R/review/plans/{id}") suspend fun deletePlan(@Path("id") id: String): Response<Unit>
    @POST("$R/review/decisions") suspend fun decide(@Body body: JsonObject): Response<Unit>
    @PATCH("$R/review/decisions/{id}") suspend fun judge(@Path("id") id: String, @Body body: JsonObject): Response<Unit>
}

/** Everything recorded on one day. */
internal class DayRecords(
    val date: String,
    val entries: List<Entry>,
    val categories: Map<String, String>,
    /** Picked for the day before and still not done. */
    val leftover: List<Scheduled>,
    val feelings: List<Feeling>,
    val types: Map<String, FeelingType>,
    val thoughts: List<Thought>,
    val events: List<Event>,
    val journals: List<Journal>,
    val plan: Plan?,
    val progress: List<Progress>,
    val interactions: List<Interaction>,
    val people: Map<String, String>,
    val calendar: Calendar,
    /** Open tasks that can still be planned: none under an achieved or abandoned goal. */
    val open: List<Task>,
    val completed: List<Task>,
)

private fun plannable(tasks: List<Task>, goals: List<Goal>): List<Task> {
    val byId = goals.associateBy { it.id }
    fun over(goalId: String?): Boolean {
        val goal = byId[goalId ?: return false] ?: return false
        return goal.status == "achieved" || goal.status == "abandoned" || over(goal.parentGoalId)
    }
    return tasks.filterNot { over(it.goalId) }
}

/** A range of days, for the month picker, insights and the week write-up. */
internal class Records(
    val entries: List<Entry>,
    val categories: List<Named>,
    val feelings: List<Feeling>,
    val types: List<FeelingType>,
    val interactions: List<Interaction>,
    val people: List<Named>,
    val goals: List<Goal>,
    val tasks: List<Task>,
    val events: List<Event>,
    val progress: List<Progress>,
    val plans: List<Plan>,
) {
    fun withFeelings(kept: List<Feeling>) =
        Records(entries, categories, kept, types, interactions, people, goals, tasks, events, progress, plans)
}

/** Earlier records were brought over from other apps to be kept, and would skew the Insights page. */
internal const val INSIGHTS_SINCE = "2026-12-01"

/** Feelings from before this weren't logged in a way that compares. */
private const val FEELINGS_SINCE = "2026-12-10"

/**
 * Reads across Reflect's modules for the day page and insights, plus the few writes the day
 * page makes itself. [revision] moves whenever anything anywhere is written.
 */
class DayRepository(retrofit: Retrofit, private val onWrite: () -> Unit = {}) {
    private val service = retrofit.create(DayService::class.java)
    private val _revision = MutableStateFlow(0)
    val revision: StateFlow<Int> = _revision.asStateFlow()

    fun invalidate() = _revision.update { it + 1 }

    private suspend fun <T> write(call: suspend () -> T): T = api { call() }.also {
        invalidate()
        onWrite()
    }

    private suspend fun writeUnit(call: suspend () -> Response<Unit>) {
        write {
            val res = call()
            if (!res.isSuccessful) throw retrofit2.HttpException(res)
        }
    }

    internal suspend fun day(date: String): DayRecords = api {
        coroutineScope {
            val entries = async { service.entries(date, date) }
            val categories = async { service.categories() }
            val feelings = async { service.feelings(date, date) }
            val types = async { service.feelingTypes() }
            val thoughts = async { service.thoughts(date, date) }
            val events = async { service.events(date, date) }
            val journals = async { service.journals(date, date) }
            val plans = async { service.plans(date, date) }
            val progress = async { service.progress(date, date) }
            val interactions = async { service.interactions(date, date) }
            val people = async { service.people() }
            val calendar = async { service.calendar(Dates.addDays(date, -1), date) }
            val open = async { service.tasks(true, null) }
            val completed = async { service.tasks(null, date) }
            val goals = async { service.goals() }
            val two = calendar.await()
            DayRecords(
                date, entries.await(), categories.await().associate { it.id to it.name },
                two.scheduled.filter { it.date < date && !it.done && it.task.kind == "one_off" },
                feelings.await(), types.await().associateBy { it.id }, thoughts.await(), events.await(),
                journals.await(), plans.await().firstOrNull(), progress.await(), interactions.await(),
                people.await().associate { it.id to it.name },
                Calendar(two.scheduled.filter { it.date == date }, two.recurring.filter { it.date == date }), plannable(open.await(), goals.await()), completed.await(),
            )
        }
    }

    internal suspend fun records(from: String, to: String): Records = api {
        coroutineScope {
            val entries = async { service.entries(from, to) }
            val categories = async { service.categories() }
            val feelings = async { service.feelings(from, to) }
            val types = async { service.feelingTypes() }
            val interactions = async { service.interactions(from, to) }
            val people = async { service.people() }
            val goals = async { service.goals() }
            val tasks = async { service.tasks(null, null) }
            val events = async { service.events(from, to) }
            val progress = async { service.progress(from, to) }
            val plans = async { service.plans(from, to) }
            Records(
                entries.await(), categories.await(), feelings.await(), types.await(), interactions.await(),
                people.await(), goals.await(), tasks.await(), events.await(), progress.await(), plans.await(),
            )
        }
    }

    internal suspend fun monthMood(from: String, to: String) = api {
        coroutineScope {
            val entries = async { service.entries(from, to) }
            val feelings = async { service.feelings(from, to) }
            val types = async { service.feelingTypes() }
            Triple(entries.await(), feelings.await(), types.await())
        }
    }

    internal suspend fun onThisDay(date: String) = api { service.onThisDay(date) }
    internal suspend fun worries() = api { service.worries() }

    internal suspend fun calendar(from: String, to: String) = api { service.calendar(from, to) }

    internal suspend fun schedule(taskId: String, date: String) = writeUnit {
        service.schedule(buildJsonObject {
            put("taskId", taskId)
            put("date", date)
        })
    }

    internal suspend fun addTask(name: String, date: String, categoryId: String?) {
        val task = write {
            service.createTask(buildJsonObject {
                put("name", name)
                if (categoryId != null) put("categoryId", categoryId)
            })
        }
        schedule(task.id, date)
    }

    internal suspend fun unschedule(id: String) = writeUnit { service.unschedule(id) }

    internal suspend fun setThoughtDone(id: String, done: Boolean) =
        write { service.patchThought(id, buildJsonObject { put("done", done) }) }

    internal suspend fun tick(item: Scheduled, date: String) {
        if (item.task.kind == "recurring") {
            writeUnit {
                if (item.done) service.uncomplete(item.task.id, date)
                else service.complete(item.task.id, buildJsonObject { put("date", date) })
            }
        } else {
            write { service.patchTask(item.task.id, buildJsonObject { put("status", if (item.done) "started" else "completed") }) }
        }
    }

    internal suspend fun setOutcome(id: String, outcome: String) =
        write { service.patchFeeling(id, buildJsonObject { put("outcome", outcome) }) }

    internal suspend fun week(date: String) = api { service.week(date) }

    internal suspend fun setAim(goalId: String, week: String, text: String?, hours: Double?, mark: String?) = writeUnit {
        service.setAim(goalId, week, buildJsonObject {
            put("text", JsonPrimitive(text))
            put("hours", JsonPrimitive(hours))
            put("mark", JsonPrimitive(mark))
        })
    }

    internal suspend fun ifThens() = api { service.ifThens() }

    /** What a plan can be about, and what it can follow. */
    internal suspend fun choices(): Pair<List<Task>, List<Named>> = api {
        coroutineScope {
            val tasks = async { service.tasks(true, null) }
            val categories = async { service.categories() }
            tasks.await() to categories.await()
        }
    }

    internal suspend fun savePlan(plan: IfThen) = writeUnit {
        val body = buildJsonObject {
            put("label", plan.label)
            put("taskId", JsonPrimitive(plan.taskId))
            put("goalId", JsonPrimitive(plan.goalId))
            put("trigger", plan.trigger)
            put("minute", JsonPrimitive(plan.minute))
            put("days", JsonArray(plan.days.map(::JsonPrimitive)))
            put("afterCategoryId", JsonPrimitive(plan.afterCategoryId))
            put("active", plan.active)
        }
        if (plan.id.isEmpty()) service.addPlan(body) else service.changePlan(plan.id, body)
    }

    internal suspend fun deletePlan(id: String) = writeUnit { service.deletePlan(id) }

    /** Writes a change into the log. With [until] it is an experiment, asked about on that day. */
    internal suspend fun decide(action: String, text: String, goalId: String? = null, until: String? = null) = writeUnit {
        service.decide(buildJsonObject {
            put("goalId", JsonPrimitive(goalId))
            put("action", action)
            put("text", text.take(300))
            put("until", JsonPrimitive(until))
        })
    }

    internal suspend fun judge(id: String, verdict: String) =
        writeUnit { service.judge(id, buildJsonObject { put("verdict", verdict) }) }

    internal suspend fun pauseGoal(id: String) {
        write { service.patchGoal(id, buildJsonObject { put("status", "paused") }) }
    }

    internal suspend fun dropTask(id: String) {
        write { service.patchTask(id, buildJsonObject { put("status", "cancelled") }) }
    }

    /** Everything that may need a reminder today or tomorrow. */
    suspend fun reminders(timezone: String): List<Reminder> = api {
        val today = Dates.today(timezone)
        coroutineScope {
            val plans = async { service.ifThens() }
            val calendar = async { service.calendar(today, Dates.addDays(today, 1)) }
            val entries = async { service.entries(Dates.addDays(today, -1), today) }
            remindersOf(plans.await(), calendar.await().scheduled, entries.await(), today, ZoneId.of(timezone))
        }
    }

    private var cachedYear: Triple<Int, String, Year>? = null

    /** The last year, grouped into days. Kept until something is written. */
    internal suspend fun year(timezone: String): Year {
        val today = Dates.today(timezone)
        cachedYear?.let { (rev, day, year) -> if (rev == revision.value && day == today) return year }
        val rev = revision.value
        val year = Year.of(records(Dates.addDays(today, -364), today), timezone)
        cachedYear = Triple(rev, today, year)
        return year
    }

    private var cachedRecent: Triple<Int, String, Year>? = null

    /** What the Insights page goes by: [year] without what was imported. */
    internal suspend fun sinceDecember(timezone: String): Year {
        val today = Dates.today(timezone)
        cachedRecent?.let { (rev, day, year) -> if (rev == revision.value && day == today) return year }
        val rev = revision.value
        val all = records(maxOf(Dates.addDays(today, -364), INSIGHTS_SINCE), today)
        val zone = ZoneId.of(timezone)
        val year = Year.of(all.withFeelings(all.feelings.filter { localDate(it.at, zone) >= FEELINGS_SINCE }), timezone)
        cachedRecent = Triple(rev, today, year)
        return year
    }
}
