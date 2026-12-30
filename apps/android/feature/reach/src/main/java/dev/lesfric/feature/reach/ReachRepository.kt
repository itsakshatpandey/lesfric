package dev.lesfric.feature.reach

import dev.lesfric.core.network.Change
import dev.lesfric.core.network.Read
import dev.lesfric.core.network.Unsaved
import dev.lesfric.core.network.api
import dev.lesfric.core.network.withFields
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.Retrofit
import retrofit2.create
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Streaming

private const val R = "reach"

private interface ReachService {
    @GET("$R/state") suspend fun state(): ReachState
    @GET("$R/jobs") suspend fun jobs(): List<JobHead>
    @GET("$R/jobs/{id}") suspend fun job(@Path("id") id: String): Job
    @POST("$R/jobs") suspend fun addJob(@Body body: JsonObject): Job
    @PATCH("$R/jobs/{id}") suspend fun patchJob(@Path("id") id: String, @Body body: JsonObject): Job
    @PATCH("$R/resumes/{id}") suspend fun patchResume(@Path("id") id: String, @Body body: JsonObject): Response<ResponseBody>
    @Streaming @GET("$R/resumes/{id}/pdf") suspend fun pdf(@Path("id") id: String): Response<ResponseBody>
    @Streaming @GET("$R/profile/pdf") suspend fun previewPdf(): Response<ResponseBody>
    @GET("$R/companies") suspend fun companies(): List<Company>
    @PATCH("$R/companies/{id}") suspend fun patchCompany(@Path("id") id: String, @Body body: JsonObject): Company
    @DELETE("$R/companies/{id}") suspend fun deleteCompany(@Path("id") id: String): Response<Unit>
    @POST("$R/companies/starters") suspend fun addStarters(): Added
    @GET("$R/profile") suspend fun profile(): Profile
    @PUT("$R/profile") suspend fun saveProfile(@Body body: Profile): Profile
    @GET("$R/skills") suspend fun skills(): Skills
    @PUT("$R/skills/mark") suspend fun mark(@Body body: JsonObject): Response<ResponseBody>
    @GET("$R/settings") suspend fun settings(): JsonObject
    @PUT("$R/settings") suspend fun saveSettings(@Body body: JsonObject): JsonObject
    @GET("$R/suggestions") suspend fun suggestions(): List<Suggestion>
    @POST("$R/suggestions/{id}") suspend fun answer(@Path("id") id: String, @Body body: JsonObject): Response<Unit>
}

/** What takes the server minutes: reading feeds, and making PDFs. */
private interface SlowService {
    @POST("$R/check") suspend fun check(): ReachState
    @GET("$R/compare/prompt") suspend fun comparePrompt(): Prompt
    @GET("$R/jobs/{id}/fit/prompt") suspend fun comparePrompt(@Path("id") id: String): Prompt
    @POST("$R/compare/reply") suspend fun compareReply(@Body body: JsonObject): Done
    @GET("$R/jobs/{id}/resume/prompt") suspend fun resumePrompt(@Path("id") id: String): Prompt
    @POST("$R/jobs/{id}/resume") suspend fun makeResume(@Path("id") id: String, @Body body: JsonObject): Job
    @POST("$R/profile/import/prompt") suspend fun importPrompt(@Body body: JsonObject): Prompt
    @POST("$R/profile/import") suspend fun importProfile(@Body body: JsonObject): Imported
    @POST("$R/companies") suspend fun addCompany(@Body body: JsonObject): AddedCompany
}

class Pdf(val name: String, val bytes: ByteArray)

fun text(value: String?): JsonElement = value?.let(::JsonPrimitive) ?: JsonNull

class ReachRepository(retrofit: Retrofit, slow: Retrofit) {
    private val service: ReachService = retrofit.create()
    private val long: SlowService = slow.create()

    private val _revision = MutableStateFlow(0)
    /** Moves after a write that other reads here depend on. */
    val revision = _revision.asStateFlow()

    fun invalidate() = _revision.update { it + 1 }

    private suspend fun <T> write(call: suspend () -> T): T = api(call).also { invalidate() }

    private suspend fun <T> sure(call: suspend () -> Response<T>): Response<T> =
        api { call().also { if (!it.isSuccessful) throw retrofit2.HttpException(it) } }

    suspend fun state() = api { service.state() }
    suspend fun jobs() = api { service.jobs() }
    suspend fun job(id: String) = api { service.job(id) }
    suspend fun companies() = api { service.companies() }
    suspend fun profile() = api { service.profile() }
    suspend fun skills() = api { service.skills() }
    suspend fun settings() = api { service.settings() }
    suspend fun suggestions() = api { service.suggestions() }

    suspend fun check() = write { long.check() }
    /** What to send in a chat to compare the next jobs with the resume, or just one job. */
    suspend fun comparePrompt(id: String? = null) = api { if (id == null) long.comparePrompt() else long.comparePrompt(id) }
    suspend fun compareReply(reply: String) = write { long.compareReply(buildJsonObject { put("reply", reply) }).done }
    suspend fun resumePrompt(id: String) = api { long.resumePrompt(id) }
    /** From a chat's answer, or without one the resume as it is. */
    suspend fun makeResume(id: String, reply: String?) = write {
        long.makeResume(id, buildJsonObject { if (reply != null) put("reply", reply) else put("plain", true) })
    }
    suspend fun importPrompt(text: String) = api { long.importPrompt(buildJsonObject { put("text", text) }) }
    suspend fun importProfile(text: String, reply: String) = api {
        long.importProfile(buildJsonObject { put("text", text); put("reply", reply) })
    }

    suspend fun addJob(fields: Map<String, String>) =
        write { service.addJob(JsonObject(fields.filterValues { it.isNotBlank() }.mapValues { JsonPrimitive(it.value.trim()) })) }

    /** Waits for the server. For what it may refuse, such as a description the feed already has. */
    suspend fun patchJob(id: String, fields: Map<String, JsonElement>) = write { service.patchJob(id, JsonObject(fields)) }

    /** Shows at once, and is sent behind. */
    fun patchJobSoon(id: String, name: String, fields: Map<String, JsonElement>) {
        Unsaved.change(name, id, withFields(id, fields)) {
            api { service.patchJob(id, JsonObject(fields)) }
            invalidate()
        }
    }

    suspend fun patchResume(id: String, body: JsonObject) {
        sure { service.patchResume(id, body) }
        invalidate()
    }

    private suspend fun file(call: suspend () -> Response<ResponseBody>): Pdf {
        val response = sure(call)
        val name = response.headers()["content-disposition"]?.substringAfter("filename=\"", "")?.substringBefore('"')
        val bytes = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { response.body()!!.bytes() }
        // Only the last part, so that a name from outside can't point somewhere else.
        return Pdf(name?.substringAfterLast('/')?.ifEmpty { null } ?: "resume.pdf", bytes)
    }

    suspend fun pdf(id: String) = file { service.pdf(id) }
    suspend fun previewPdf() = file { service.previewPdf() }

    suspend fun addCompany(name: String, url: String, group: String) = write {
        long.addCompany(buildJsonObject {
            put("name", name.trim())
            put("careersUrl", url.trim())
            put("group", group)
        })
    }

    suspend fun patchCompany(id: String, body: JsonObject) = write { service.patchCompany(id, body) }

    fun patchCompanySoon(id: String, name: String, fields: Map<String, JsonElement>) {
        Unsaved.change(name, id, withFields(id, fields)) { api { service.patchCompany(id, JsonObject(fields)) } }
    }

    suspend fun deleteCompany(id: String) {
        sure { service.deleteCompany(id) }
        invalidate()
    }

    suspend fun addStarters() = write { service.addStarters().added }
    suspend fun saveProfile(profile: Profile) = write { service.saveProfile(profile) }
    suspend fun saveSettings(settings: JsonObject) = write { service.saveSettings(settings) }

    /** [level] is "know", "learning" or null to take the mark away. */
    fun markSoon(name: String, level: String?) {
        Unsaved.change(name, "reach-skill:$name", marked(name, level)) {
            sure { service.mark(buildJsonObject { put("name", name); put("level", text(level)) }) }
            invalidate()
        }
    }

    private fun marked(name: String, level: String?): Change = object : Change {
        override fun touches(read: Read, text: String) = read.path == "$R/skills"
        override fun apply(read: Read, body: JsonElement): JsonElement {
            if (read.path != "$R/skills" || body !is JsonObject) return body
            val others = (body["skillSet"] as? JsonArray).orEmpty().filter { (it as? JsonObject)?.get("name") != JsonPrimitive(name) }
            val mine = level?.let { buildJsonObject { put("name", name); put("level", it) } }
            return JsonObject(body + ("skillSet" to JsonArray(others + listOfNotNull(mine))))
        }
    }

    suspend fun answerSuggestion(id: String, accept: Boolean, jobId: String?) {
        sure {
            service.answer(id, buildJsonObject {
                put("accept", accept)
                if (jobId != null) put("jobId", jobId)
            })
        }
        invalidate()
    }
}
