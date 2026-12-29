package dev.lesfric.feature.reflect.connect.data

import dev.lesfric.core.network.Change
import dev.lesfric.core.network.Unsaved
import dev.lesfric.core.network.changedFrom
import dev.lesfric.core.network.draft
import dev.lesfric.core.network.joins
import dev.lesfric.core.network.noChange
import dev.lesfric.core.network.plus
import dev.lesfric.core.network.text
import dev.lesfric.core.network.with
import dev.lesfric.core.network.withFields
import dev.lesfric.core.network.without
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import dev.lesfric.core.network.api
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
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
data class Person(
    val id: String,
    val name: String,
    val group: String? = null,
    val from: String? = null,
    val metAt: String? = null,
    val dob: String? = null,
    val document: String = "",
    val askNext: List<String> = emptyList(),
    val lastSeen: String? = null,
    val totalMinutes: Double = 0.0,
    val recentMinutes: Double = 0.0,
    val interactionCount: Int = 0,
)

@Serializable
data class Template(val template: String)

@Serializable
data class LinkedEntry(val id: String, val label: String)

/** A standalone interaction, or a time entry with people on it. */
@Serializable
data class Interaction(
    val kind: String,
    val id: String,
    val personIds: List<String> = emptyList(),
    val date: String? = null,
    val start: String? = null,
    val end: String? = null,
    val summary: String? = null,
    val medium: String? = null,
    val initiatedBy: List<String> = emptyList(),
    val topic: String? = null,
    val reason: String? = null,
    val timeEntry: LinkedEntry? = null,
) {
    val allDay: Boolean get() = start == null
}

/** A way of interacting that the user added. */
@Serializable
data class CustomMedium(val id: String, val name: String)

@Serializable
data class TrackedTask(val name: String)

/** What Connect needs to know about a time entry, to offer linking to it. */
@Serializable
data class TrackedEntry(
    val id: String,
    val title: String? = null,
    val task: TrackedTask? = null,
    val start: String,
    val end: String? = null,
)

@Serializable
data class Stats(
    val people: List<PersonTime>,
    val mood: Mood,
    val drifting: List<Drifting>,
    /** The same, judged only on December 2026 onwards. */
    val driftingRecent: List<Drifting> = emptyList(),
    val onYourMind: List<OnYourMind>,
    val together: Together,
    val whoForWhat: WhoForWhat,
) {
    @Serializable
    data class PersonTime(val id: String, val name: String, val minutes: Double, val previousMinutes: Double, val interactions: Int)

    @Serializable
    data class Mood(val baseline: Double? = null, val minSamples: Int, val people: List<PersonMood>)

    @Serializable
    data class PersonMood(val id: String, val name: String, val average: Double, val samples: Int)

    @Serializable
    data class Drifting(val id: String, val name: String, val usualGapDays: Double, val daysSince: Int)

    @Serializable
    data class OnYourMind(val id: String, val name: String, val thoughts: Int, val feelings: Int, val minutes: Double)

    @Serializable
    data class DayMood(val average: Double? = null, val days: Int)

    @Serializable
    data class Together(val trackedMinutes: Double, val togetherMinutes: Double, val moodWithPeople: DayMood, val moodAlone: DayMood)

    @Serializable
    data class CategoryRef(val id: String? = null, val name: String, val color: String? = null)

    @Serializable
    data class PersonSplit(val id: String, val name: String, val minutes: List<Double>)

    @Serializable
    data class WhoForWhat(val categories: List<CategoryRef>, val people: List<PersonSplit>)
}

private const val C = "reflect/connect"

internal interface ConnectService {
    @GET("$C/people") suspend fun people(): List<Person>
    @GET("$C/people/{id}") suspend fun person(@Path("id") id: String): Person
    @POST("$C/people") suspend fun createPerson(@Body body: JsonObject): Person
    @PATCH("$C/people/{id}") suspend fun updatePerson(@Path("id") id: String, @Body body: JsonObject): Person
    @DELETE("$C/people/{id}") suspend fun deletePerson(@Path("id") id: String): Response<Unit>
    @GET("$C/person-template") suspend fun template(): Template
    @PUT("$C/person-template") suspend fun saveTemplate(@Body body: JsonObject): Response<Unit>

    @GET("$C/mediums") suspend fun mediums(): List<CustomMedium>
    @POST("$C/mediums") suspend fun createMedium(@Body body: JsonObject): CustomMedium
    @PATCH("$C/mediums/{id}") suspend fun renameMedium(@Path("id") id: String, @Body body: JsonObject): CustomMedium

    @GET("$C/interactions") suspend fun interactions(@Query("from") from: String, @Query("to") to: String): List<Interaction>
    @GET("$C/interactions") suspend fun interactionsWith(@Query("personId") personId: String): List<Interaction>
    @POST("$C/interactions") suspend fun createInteraction(@Body body: JsonObject): Interaction
    @PATCH("$C/interactions/{id}") suspend fun updateInteraction(@Path("id") id: String, @Body body: JsonObject): Interaction
    @DELETE("$C/interactions/{id}") suspend fun deleteInteraction(@Path("id") id: String): Response<Unit>

    @GET("reflect/chronicle/entries") suspend fun trackedEntries(@Query("from") from: String, @Query("to") to: String): List<TrackedEntry>

    @GET("$C/stats") suspend fun stats(@Query("range") range: String, @Query("offset") offset: Int): Stats
}

/** People and interactions over the API. Every write bumps [revision] and calls [onWrite]. */
class ConnectRepository(retrofit: Retrofit, private val onWrite: () -> Unit = {}) {
    private val service = retrofit.create(ConnectService::class.java)
    private val _revision = MutableStateFlow(0)
    val revision: StateFlow<Int> = _revision.asStateFlow()
    private val asked = MutableStateFlow<String?>(null)
    /** The person another part of the app wants shown. */
    val openRequest: StateFlow<String?> = asked.asStateFlow()
    fun requestOpen(personId: String?) { asked.value = personId }

    /** Something outside Connect changed; reload what is on screen. */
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

    suspend fun people() = api { service.people() }
    suspend fun person(id: String) = api { service.person(id) }
    /** Creates a person, or changes the one with [id]. */
    suspend fun savePerson(id: String?, body: JsonObject) =
        write { if (id == null) service.createPerson(body) else service.updatePerson(id, body) }
    suspend fun deletePerson(id: String) = writeUnit { service.deletePerson(id) }
    suspend fun template() = api { service.template() }.template
    suspend fun saveTemplate(text: String) = writeUnit { service.saveTemplate(buildJsonObject { put("template", text) }) }

    suspend fun mediums() = api { service.mediums() }
    /** Adds a medium, or renames the one with [id]. */
    suspend fun saveMedium(id: String?, name: String) = write {
        val body = buildJsonObject { put("name", name) }
        if (id == null) service.createMedium(body) else service.renameMedium(id, body)
    }

    suspend fun interactions(from: String, to: String) = api { service.interactions(from, to) }
    suspend fun interactionsWith(personId: String) = api { service.interactionsWith(personId) }
    suspend fun saveInteraction(id: String?, body: JsonObject) =
        write { if (id == null) service.createInteraction(body) else service.updateInteraction(id, body) }
    suspend fun deleteInteraction(id: String) = writeUnit { service.deleteInteraction(id) }

    suspend fun trackedEntries(from: String, to: String) = api { service.trackedEntries(from, to) }

    suspend fun stats(range: String, offset: Int) = api { service.stats(range, offset) }

    // What follows shows at once and is sent in the background: see Unsaved.

    fun editPersonSoon(before: Person, body: JsonObject) {
        val sent = body.changedFrom(draft(Person.serializer(), before))
        if (sent.isNotEmpty()) Unsaved.change(body.text("name") ?: before.name, before.id, withFields(before.id, sent)) { savePerson(before.id, sent) }
    }

    /** Saves a new interaction, or changes [before]. [entry] is the time entry it will be connected to. */
    fun saveInteractionSoon(before: Interaction?, body: JsonObject, entry: LinkedEntry?, name: String, zone: ZoneId) {
        val linked = mapOf("timeEntry" to (entry?.let { draft(LinkedEntry.serializer(), it) } ?: JsonNull))
        if (before == null) {
            Unsaved.add(name, { id -> joinsFeed(shown(body).with(linked + ("id" to JsonPrimitive(id))), zone) }) { saveInteraction(null, body).id }
            return
        }
        fun same(at: String?) = at?.let { Instant.parse(it).toString() }
        val old = draft(Interaction.serializer(), before.copy(start = same(before.start), end = same(before.end)))
        val sent = body.changedFrom(old)
        if (sent.isEmpty()) return
        val change = withFields(before.id, shown(sent).with(linked)) + joinsFeed(old.with(shown(body)).with(linked), zone)
        Unsaved.change(name, before.id, change) { saveInteraction(before.id, sent) }
    }

    fun deleteInteractionSoon(id: String) = Unsaved.change("Deleting an interaction", id, without(id)) { deleteInteraction(id) }
}

/** [body] as the server tells it. The time entry it asks for comes back in another form. */
private fun shown(body: JsonObject) =
    JsonObject(body - "timeEntryId" - "newTimeEntry" + ("kind" to JsonPrimitive("interaction")))

private fun startOf(item: JsonObject, zone: ZoneId): Instant? =
    item.text("start")?.let(Instant::parse) ?: item.text("date")?.let { LocalDate.parse(it).atStartOfDay(zone).toInstant() }

/** [item] joins the lists of its days and of the people in it, the newest first. */
private fun joinsFeed(item: JsonObject, zone: ZoneId): Change {
    val start = startOf(item, zone) ?: return noChange
    val first = item.text("date") ?: start.atZone(zone).toLocalDate().toString()
    val last = item.text("end")?.let { Instant.parse(it).atZone(zone).toLocalDate().toString() } ?: first
    val people = (item["personIds"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull }
    return joins(item, { other -> startOf(other, zone).let { it != null && it <= start } }) { read ->
        read.path == "$C/interactions" && read.meets(first, last) && read["personId"].let { it == null || it in people }
    }
}
