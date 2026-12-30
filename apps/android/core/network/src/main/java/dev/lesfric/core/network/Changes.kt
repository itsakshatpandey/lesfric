package dev.lesfric.core.network

import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import okhttp3.HttpUrl

/** What a read asked for: its path after `/api/v1/`, and its query. */
class Read internal constructor(val path: String, internal val query: Map<String, String?>) {
    operator fun get(name: String): String? = query[name]

    /** Whether [date] is in the days this asked for. A read that names none has them all. */
    fun covers(date: String): Boolean = (query["from"] ?: date) <= date && date <= (query["to"] ?: date)

    /** Whether any of the days from [first] to [last] is in what this asked for. */
    fun meets(first: String, last: String): Boolean = (query["from"] ?: first) <= last && first <= (query["to"] ?: last)

    internal val key = path + query.entries.sortedBy { it.key }.joinToString("&", "?") { "${it.key}=${it.value}" }

    companion object {
        private const val API = "/api/v1/"

        /** Null for what isn't kept: pictures, and notes, which have a saver of their own. */
        internal fun of(url: HttpUrl): Read? {
            val path = url.encodedPath.substringAfter(API, "")
            val kept = path.startsWith("reflect/") || path.startsWith("stats/") || path.startsWith("reach/")
            // Files are bytes, which aren't kept as text.
            if (!kept || path.endsWith("/file") || path.endsWith("/pdf")) return null
            return Read(path, url.queryParameterNames.associateWith { url.queryParameter(it) })
        }
    }
}

/**
 * How something that was just done changes what the server said earlier. It has to leave alone
 * what it doesn't know, and come to the same when it is applied twice.
 */
interface Change {
    /** A quick look, so that most answers needn't be taken apart. */
    fun touches(read: Read, text: String): Boolean
    fun apply(read: Read, body: JsonElement): JsonElement
}

val noChange: Change = object : Change {
    override fun touches(read: Read, text: String) = false
    override fun apply(read: Read, body: JsonElement) = body
}

operator fun Change.plus(other: Change): Change = object : Change {
    override fun touches(read: Read, text: String) = this@plus.touches(read, text) || other.touches(read, text)
    override fun apply(read: Read, body: JsonElement) = other.apply(read, this@plus.apply(read, body))
}

/** [value] as the server would send it. */
fun <T> draft(serializer: KSerializer<T>, value: T): JsonObject = json.encodeToJsonElement(serializer, value).jsonObject

/**
 * Only what differs from [before], so that saving a form can't put back something that was changed
 * elsewhere since it was opened. [always] names what the server wants to see in any case.
 */
fun JsonObject.changedFrom(before: JsonObject, vararg always: String): JsonObject =
    JsonObject(filter { (key, value) -> key in always || key !in before || before[key] != value })

val JsonObject.id: String? get() = text("id")
fun JsonObject.text(name: String): String? = (this[name] as? JsonPrimitive)?.contentOrNull
fun JsonObject.with(fields: Map<String, JsonElement>): JsonObject = JsonObject(this + fields)

/** Rebuilds every object in here with [f], the outer ones first. Null drops it from its list. */
private fun JsonElement.each(f: (JsonObject) -> JsonObject?): JsonElement? = when (this) {
    is JsonArray -> JsonArray(mapNotNull { it.each(f) })
    is JsonObject -> f(this)?.let { o -> JsonObject(o.mapValues { (_, v) -> v.each(f) ?: JsonNull }) }
    else -> this
}

/** Changes every object that [f] knows, in the reads that mention one of [ids]. */
fun rewrite(vararg ids: String, f: (JsonObject) -> JsonObject?): Change = object : Change {
    override fun touches(read: Read, text: String) = ids.any { it in text }
    override fun apply(read: Read, body: JsonElement) = body.each(f) ?: body
}

/** The thing with [id] gets [fields], as far as it has them where it is shown. */
fun withFields(id: String, fields: Map<String, JsonElement>): Change = rewrite(id) { o ->
    if (o.id == id) o.with(fields.filterKeys { it in o }) else o
}

/** The things with these [ids] are gone, and so is what hangs on them, such as a deleted task's plans. */
fun without(vararg ids: String): Change = rewrite(*ids) { o ->
    if (o.id in ids || "date" in o && (o["task"] as? JsonObject)?.id in ids) null else o
}

/**
 * [item] joins the lists that [belongs] picks, unless it is in there already. It goes in front of
 * the first one that [before] says it comes before, on top without it.
 */
fun joins(item: JsonObject, before: ((JsonObject) -> Boolean)? = null, belongs: (Read) -> Boolean): Change = object : Change {
    override fun touches(read: Read, text: String) = belongs(read)
    override fun apply(read: Read, body: JsonElement): JsonElement {
        if (body !is JsonArray || !belongs(read) || body.any { (it as? JsonObject)?.id == item.id }) return body
        val at = if (before == null) 0 else body.indexOfFirst { it is JsonObject && before(it) }
        return JsonArray(body.toMutableList().apply { add(if (at < 0) size else at, item) })
    }
}

/** [item] joins the list called [field] in the objects that [into] picks, at its end. */
fun joinsField(item: JsonObject, field: String, belongs: (Read) -> Boolean, into: (JsonObject) -> Boolean): Change = object : Change {
    override fun touches(read: Read, text: String) = belongs(read)
    override fun apply(read: Read, body: JsonElement): JsonElement {
        if (!belongs(read)) return body
        return body.each { o ->
            val list = o[field] as? JsonArray
            if (list == null || !into(o) || list.any { (it as? JsonObject)?.id == item.id }) o
            else o.with(mapOf(field to JsonArray(list + item)))
        } ?: body
    }
}

/** Puts [body] in the place of what [belongs] picks. */
fun replaces(body: JsonElement, belongs: (Read) -> Boolean): Change = object : Change {
    private val replacement = body
    override fun touches(read: Read, text: String) = belongs(read)
    override fun apply(read: Read, body: JsonElement) = if (belongs(read)) replacement else body
}

private const val TASKS = "reflect/commit/tasks"
private const val SCHEDULE = "reflect/commit/schedule"

/** A task moved to another [status], also where it is on the calendar. */
fun taskStatus(id: String, status: String): Change = rewrite(id) { o ->
    val task = o["task"] as? JsonObject
    when {
        o.id == id && "kind" in o && "status" in o -> o.with(mapOf("status" to JsonPrimitive(status)))
        "done" in o && task?.id == id && task.text("kind") == "one_off" -> o.with(mapOf("done" to JsonPrimitive(status == "completed")))
        else -> o
    }
}

/** A repeating task ticked, or not after all, on [date]. */
fun taskDone(id: String, date: String, today: String, done: Boolean): Change = rewrite(id) { o ->
    when {
        "done" in o && o.text("date") == date && (o["task"] as? JsonObject)?.id == id -> o.with(mapOf("done" to JsonPrimitive(done)))
        date == today && o.id == id && "isDoneToday" in o && o.text("isDoneToday") != "$done" -> {
            val count = (o.text("completionCount")?.toIntOrNull() ?: 0) + if (done) 1 else -1
            o.with(mapOf("isDoneToday" to JsonPrimitive(done), "completionCount" to JsonPrimitive(maxOf(0, count))))
        }
        else -> o
    }
}

/** [task] joins the task lists, and its goal's tree. */
fun newTask(task: JsonObject): Change {
    val goal = task.text("goalId")
    return joins(task) { it.path == TASKS && it["completedOn"] == null } +
        joinsField(task, "tasks", { goal != null && it.path.endsWith("/tree") }) { it.id == goal }
}

/** [plan] is on the calendar on its date, wherever it was before. */
fun planned(plan: JsonObject): Change {
    val date = plan.text("date").orEmpty()
    return withFields(plan.id.orEmpty(), plan.filterKeys { it == "date" || it == "start" || it == "end" }) +
        joinsField(plan, "scheduled", { it.path == SCHEDULE && it.covers(date) }) { true }
}
