package dev.lesfric.feature.reflect.connect.data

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
}
