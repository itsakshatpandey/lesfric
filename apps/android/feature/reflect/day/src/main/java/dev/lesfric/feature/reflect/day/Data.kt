package dev.lesfric.feature.reflect.day

import dev.lesfric.core.network.with
import dev.lesfric.core.network.noChange
import dev.lesfric.core.network.text
import dev.lesfric.core.network.Change
import dev.lesfric.core.network.Read
import dev.lesfric.core.network.Remembered
import dev.lesfric.core.network.Unsaved
import dev.lesfric.core.network.draft
import dev.lesfric.core.network.id
import dev.lesfric.core.network.joins
import dev.lesfric.core.network.planned
import dev.lesfric.core.network.plus
import dev.lesfric.core.network.taskDone
import dev.lesfric.core.network.taskStatus
import dev.lesfric.core.network.withFields
import dev.lesfric.core.network.without
import java.time.Instant
import kotlinx.serialization.json.JsonElement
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
    val personIds: List<String> = emptyList(),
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

/** What a day is called and how it went, out of 10. */
@Serializable
internal data class DayMark(val date: String, val title: String? = null, val rating: Double? = null, val oldScale: Boolean = false)

@Serializable
internal data class Lost(val label: String, val minutes: Int)

@Serializable
internal data class Made(val id: String)

private const val R = "reflect"

internal interface DayService {
    @GET("$R/chronicle/entries") suspend fun entries(@Query("from") from: String, @Query("to") to: String): List<Entry>
    @GET("$R/chronicle/categories") suspend fun categories(): List<Named>
    @GET("$R/capture/feelings") suspend fun feelings(@Query("from") from: String, @Query("to") to: String): List<Feeling>
    @PATCH("$R/capture/feelings/{id}") suspend fun patchFeeling(@Path("id") id: String, @Body body: JsonObject): Feeling
    @GET("$R/capture/day-marks") suspend fun dayMarks(@Query("from") from: String, @Query("to") to: String): List<DayMark>
    @PUT("$R/capture/day-marks/{date}") suspend fun putDayMark(@Path("date") date: String, @Body body: JsonObject): Response<Unit>
    @DELETE("$R/capture/day-marks/{date}") suspend fun deleteDayMark(@Path("date") date: String): Response<Unit>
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
    @POST("$R/commit/schedule") suspend fun schedule(@Body body: JsonObject): Made
    @DELETE("$R/commit/schedule/{id}") suspend fun unschedule(@Path("id") id: String): Response<Unit>
    @PATCH("$R/capture/thoughts/{id}") suspend fun patchThought(@Path("id") id: String, @Body body: JsonObject): Thought
    @POST("$R/commit/tasks") suspend fun createTask(@Body body: JsonObject): Task
    @PATCH("$R/commit/tasks/{id}") suspend fun patchTask(@Path("id") id: String, @Body body: JsonObject): Task
    @POST("$R/commit/tasks/{id}/completions") suspend fun complete(@Path("id") id: String, @Body body: JsonObject): Response<Unit>
    @DELETE("$R/commit/tasks/{id}/completions/{date}") suspend fun uncomplete(@Path("id") id: String, @Path("date") date: String): Response<Unit>
    @GET("$R/review/week/{date}") suspend fun week(@Path("date") date: String): WeekReview
    @PUT("$R/review/targets/{id}/{week}") suspend fun setTarget(@Path("id") id: String, @Path("week") week: String, @Body body: JsonObject): Response<Unit>
    @DELETE("$R/review/targets/{id}/{week}") suspend fun removeTarget(@Path("id") id: String, @Path("week") week: String): Response<Unit>
    @PUT("$R/review/written/{id}/{week}") suspend fun writePlan(@Path("id") id: String, @Path("week") week: String, @Body body: JsonObject): Response<Unit>
    @POST("$R/review/offers/{id}/{week}/dismiss") suspend fun dismissOffer(@Path("id") id: String, @Path("week") week: String): Response<Unit>
    @POST("$R/review/week/{date}/done") suspend fun finishReview(@Path("date") date: String): Response<Unit>
    @GET("stats/distractions") suspend fun distractions(@Query("from") from: String, @Query("to") to: String): List<Lost>
    @GET("$R/review/plans") suspend fun ifThens(): List<IfThen>
    @POST("$R/review/plans") suspend fun addPlan(@Body body: JsonObject): Response<Unit>
    @PUT("$R/review/plans/{id}") suspend fun changePlan(@Path("id") id: String, @Body body: JsonObject): Response<Unit>
    @DELETE("$R/review/plans/{id}") suspend fun deletePlan(@Path("id") id: String): Response<Unit>
}

private const val PLANS = "reflect/review/plans"

private const val WEEKS = "reflect/review/week/"

/** Changes what is shown of the week starting on [week], wherever that was asked for. */
private fun inWeek(week: String, id: String, f: (JsonObject) -> JsonObject): Change = object : Change {
    override fun touches(read: Read, text: String) = read.path.startsWith(WEEKS) && week in text
    override fun apply(read: Read, body: JsonElement): JsonElement =
        if (!read.path.startsWith(WEEKS) || body !is JsonObject || body.text("week") != week) body else f(body)
}

/** [pick] is among the week's targets, new or as it is now. */
private fun withTarget(week: String, pick: WeekTarget): Change = inWeek(week, pick.id) { body ->
    val targets = body["targets"] as? JsonArray ?: return@inWeek body
    val item = draft(WeekTarget.serializer(), pick.copy(dropped = false))
    var found = false
    val next = targets.map {
        val o = it as? JsonObject ?: return@map it
        when {
            o.id == pick.id -> item.also { found = true }
            // There is one main pick at most.
            pick.main -> o.with(mapOf("main" to JsonPrimitive(false)))
            else -> o
        }
    }
    val previous = (body["previous"] as? JsonArray).orEmpty().filterNot { (it as? JsonObject)?.id == pick.id }
    body.with(mapOf("targets" to JsonArray(if (found) next else next + item), "previous" to JsonArray(previous)))
}

/** An offer that was taken up isn't made again. */
private fun taken(plan: IfThen): Change = object : Change {
    private fun answered(offer: JsonObject): Boolean {
        val name = offer.text("name")
        return offer.id == plan.goalId || plan.label == "Work on $name" || plan.label == "Make time for $name"
    }
    override fun touches(read: Read, text: String) = read.path.startsWith(WEEKS)
    override fun apply(read: Read, body: JsonElement): JsonElement {
        val offers = (body as? JsonObject)?.get("offers") as? JsonArray
        if (!read.path.startsWith(WEEKS) || offers == null) return body
        return (body as JsonObject).with(mapOf("offers" to JsonArray(offers.filterNot { it is JsonObject && answered(it) })))
    }
}

/** A worry that has its ending is no longer asked about. */
private fun answered(id: String): Change = object : Change {
    override fun touches(read: Read, text: String) = read.path == "reflect/capture/worries" && id in text
    override fun apply(read: Read, body: JsonElement) =
        if (read.path != "reflect/capture/worries" || body !is JsonArray) body
        else JsonArray(body.filterNot { (it as? JsonObject)?.id == id })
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
    /** Categories left out of focus figures. */
    val outOfFocus: Set<String> = emptySet(),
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
                categories.await().filter { it.leisure }.map { it.id }.toSet(),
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

    internal suspend fun schedule(taskId: String, date: String) = write {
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

    private suspend fun setTarget(week: String, pick: WeekTarget) = writeUnit {
        service.setTarget(pick.id, week, buildJsonObject {
            put("kind", pick.kind)
            put("minutes", JsonPrimitive(pick.minutes.takeIf { pick.kind != "person" }))
            put("lines", JsonArray(pick.lines.map { draft(TargetLine.serializer(), it) }))
            put("main", pick.main)
        })
    }

    /** Sets a new pick for [week], or changes one. */
    internal fun setTargetSoon(week: String, pick: WeekTarget) {
        Unsaved.change(pick.name, pick.id, withTarget(week, pick), turn = "targets") { setTarget(week, pick) }
    }

    internal fun dropTargetSoon(week: String, pick: WeekTarget) {
        val change = inWeek(week, pick.id) { body ->
            val targets = body["targets"] as? JsonArray ?: return@inWeek body
            body.with(mapOf("targets" to JsonArray(targets.map {
                if (it is JsonObject && it.id == pick.id) it.with(mapOf("dropped" to JsonPrimitive(true))) else it
            })))
        }
        Unsaved.change("Dropping ${pick.name}", pick.id, change, turn = "targets") {
            writeUnit { service.removeTarget(pick.id, week) }
        }
    }

    /** What is planned for a category that week, in words. An empty text takes it away. */
    internal fun writePlanSoon(week: String, categoryId: String, name: String, text: String) {
        val change = inWeek(week, categoryId) { body ->
            val written = body["written"] as? JsonArray ?: return@inWeek body
            val others = written.filterNot { (it as? JsonObject)?.text("categoryId") == categoryId }
            val own = draft(Written.serializer(), Written(categoryId, text))
            body.with(mapOf("written" to JsonArray(if (text.isEmpty()) others else others + own)))
        }
        Unsaved.change("Plan for $name", categoryId, change, turn = "written-$categoryId") {
            writeUnit { service.writePlan(categoryId, week, buildJsonObject { put("text", text) }) }
        }
    }

    internal fun dismissOfferSoon(week: String, offer: Offer) {
        val change = inWeek(week, offer.id) { body ->
            val offers = body["offers"] as? JsonArray ?: return@inWeek body
            body.with(mapOf("offers" to JsonArray(offers.filterNot { (it as? JsonObject)?.id == offer.id })))
        }
        Unsaved.change("Ignoring an offer", offer.id, change) { writeUnit { service.dismissOffer(offer.id, week) } }
    }

    /** The goals of any timer running now. */
    internal suspend fun runningGoals(today: String): Set<String> = api {
        service.entries(today, today).filter { it.end == null }.flatMap { e -> e.tasks.mapNotNull { it.goalId } }.toSet()
    }

    internal suspend fun dayMark(date: String): DayMark? = api { service.dayMarks(date, date) }.firstOrNull { it.date == date }

    /** Nothing left to say about the day removes the mark. */
    internal fun setDayMarkSoon(date: String, title: String?, rating: Double?) {
        val change = object : Change {
            override fun touches(read: Read, text: String) = read.path == "reflect/capture/day-marks" && read.covers(date)
            override fun apply(read: Read, body: JsonElement): JsonElement {
                if (read.path != "reflect/capture/day-marks" || !read.covers(date) || body !is JsonArray) return body
                val others = body.filterNot { (it as? JsonObject)?.text("date") == date }
                if (title == null && rating == null) return JsonArray(others)
                return JsonArray(others + draft(DayMark.serializer(), DayMark(date, title, rating)))
            }
        }
        Unsaved.change("Naming the day", "mark-$date", change) {
            writeUnit {
                if (title == null && rating == null) service.deleteDayMark(date)
                else service.putDayMark(date, buildJsonObject {
                    put("title", JsonPrimitive(title))
                    put("rating", JsonPrimitive(rating))
                })
            }
        }
    }

    internal suspend fun finishReview(week: String) = writeUnit { service.finishReview(week) }

    internal suspend fun distractions(from: String, to: String) = api { service.distractions(from, to) }

    internal suspend fun thoughts(from: String, to: String) = api { service.thoughts(from, to) }

    internal suspend fun ifThens() = api { service.ifThens() }

    /** What a plan can be about, and what it can follow. */
    internal suspend fun choices(): Pair<List<Task>, List<Named>> = api {
        coroutineScope {
            val tasks = async { service.tasks(true, null) }
            val categories = async { service.categories() }
            tasks.await() to categories.await()
        }
    }

    /** Returns the id of the plan. */
    internal suspend fun savePlan(plan: IfThen): String {
        writeUnit {
        val body = buildJsonObject {
            put("label", plan.label)
            put("taskId", JsonPrimitive(plan.taskId))
            put("goalId", JsonPrimitive(plan.goalId))
            put("trigger", plan.trigger)
            put("minute", JsonPrimitive(plan.minute))
            put("days", JsonArray(plan.days.map(::JsonPrimitive)))
            put("afterCategoryId", JsonPrimitive(plan.afterCategoryId))
            put("active", plan.active)
            put("until", JsonPrimitive(plan.until))
        }
            if (plan.id.isEmpty()) service.addPlan(body) else service.changePlan(plan.id, body)
        }
        return plan.id
    }

    internal suspend fun deletePlan(id: String) = writeUnit { service.deletePlan(id) }

    internal suspend fun dropTask(id: String) {
        write { service.patchTask(id, buildJsonObject { put("status", "cancelled") }) }
    }

    // What follows shows at once and is sent in the background: see Unsaved.

    /** Puts [task] on [date]. */
    internal fun scheduleSoon(task: TaskInfo, date: String) {
        Unsaved.add(task.name, { id -> planned(draft(Scheduled.serializer(), Scheduled(id, date, task = task, done = false))) }) {
            schedule(task.id, date).id
        }
    }

    /** A new task, on [date] from the start. */
    internal fun addTaskSoon(name: String, date: String, categoryId: String?) {
        // Kept, so that trying again doesn't make the task twice.
        var made: String? = null
        Unsaved.add(name, { id ->
            planned(draft(Scheduled.serializer(), Scheduled(id, date, task = TaskInfo("", name, "one_off", "not_started"), done = false)))
        }) {
            val taskId = made ?: write {
                service.createTask(buildJsonObject {
                    put("name", name)
                    if (categoryId != null) put("categoryId", categoryId)
                })
            }.id.also { made = it }
            schedule(taskId, date).id
        }
    }

    internal fun unscheduleSoon(item: Scheduled) =
        Unsaved.change("Taking ${item.task.name} off a day", item.id, without(item.id)) { unschedule(item.id) }

    internal fun tickSoon(item: Scheduled, date: String, today: String) {
        val change = if (item.task.kind == "recurring") taskDone(item.task.id, date, today, !item.done)
        else taskStatus(item.task.id, if (item.done) "started" else "completed")
        Unsaved.change(item.task.name, item.id, change, turn = item.task.id) { tick(item, date) }
    }

    internal fun setThoughtDoneSoon(id: String, done: Boolean) {
        val shown = mapOf("doneAt" to JsonPrimitive(if (done) Instant.now().toString() else null))
        Unsaved.change("Ticking off a thought", id, withFields(id, shown)) { setThoughtDone(id, done) }
    }

    internal fun setOutcomeSoon(worry: Worry, outcome: String) {
        val change = withFields(worry.id, mapOf("outcome" to JsonPrimitive(outcome))) + answered(worry.id)
        Unsaved.change("How ${worry.name.lowercase()} turned out", worry.id, change) { setOutcome(worry.id, outcome) }
    }

    internal fun savePlanSoon(plan: IfThen) {
        if (plan.id.isNotEmpty()) {
            val shown = draft(IfThen.serializer(), plan)
            return Unsaved.change(plan.label, plan.id, withFields(plan.id, shown)) { savePlan(plan) }
        }
        val offered = if (plan.until != null) taken(plan) else noChange
        Unsaved.add(plan.label, { id -> joins(draft(IfThen.serializer(), plan.copy(id = id))) { it.path == PLANS } + offered }) { savePlan(plan) }
    }

    internal fun deletePlanSoon(plan: IfThen) =
        Unsaved.change("Deleting a reminder", plan.id, without(plan.id)) { deletePlan(plan.id) }

    internal fun dropTaskSoon(id: String, name: String) =
        Unsaved.change("Dropping $name", id, taskStatus(id, "cancelled")) { dropTask(id) }

    /** Everything that may need a reminder today or tomorrow. */
    suspend fun reminders(timezone: String): List<Reminder> = api {
        val today = Dates.today(timezone)
        coroutineScope {
            val plans = async { service.ifThens() }
            val calendar = async { service.calendar(today, Dates.addDays(today, 1)) }
            val entries = async { service.entries(Dates.addDays(today, -1), today) }
            val week = async { service.week(today) }
            val zone = ZoneId.of(timezone)
            val list = remindersOf(plans.await(), calendar.await().scheduled, entries.await(), today, zone)
            (list + listOfNotNull(reviewReminder(today, week.await().last.pending, zone))).sortedBy { it.at }
        }
    }

    private var cachedYear: Triple<Int, String, Year>? = null

    /** The last year, grouped into days. Kept until something is written. */
    internal suspend fun year(timezone: String): Year {
        val today = Dates.today(timezone)
        cachedYear?.let { (rev, day, year) -> if (rev == revision.value && day == today) return year }
        val rev = revision.value
        val year = Year.of(records(Dates.addDays(today, -364), today), timezone)
        // One put together from what is remembered mustn't pass for the server's answer.
        if (!Remembered.isOn) cachedYear = Triple(rev, today, year)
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
        if (!Remembered.isOn) cachedRecent = Triple(rev, today, year)
        return year
    }
}
