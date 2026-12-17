package dev.lesfric.feature.reflect.capture.data

import dev.lesfric.core.network.api
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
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
data class FeelingType(val id: String, val name: String, val color: String, val tone: Int)

@Serializable
data class Feeling(
    val id: String,
    val feelingTypeId: String,
    val note: String? = null,
    val personIds: List<String> = emptyList(),
    val at: String,
)

@Serializable
data class Thought(
    val id: String,
    val text: String,
    val personIds: List<String> = emptyList(),
    val at: String,
)

private const val C = "reflect/capture"

internal interface CaptureService {
    @GET("$C/feeling-types") suspend fun feelingTypes(): List<FeelingType>
    @POST("$C/feeling-types") suspend fun createFeelingType(@Body body: JsonObject): FeelingType
    @PATCH("$C/feeling-types/{id}") suspend fun updateFeelingType(@Path("id") id: String, @Body body: JsonObject): FeelingType
    @DELETE("$C/feeling-types/{id}") suspend fun deleteFeelingType(@Path("id") id: String): Response<Unit>

    @GET("$C/feelings") suspend fun feelings(@Query("personId") personId: String): List<Feeling>
    @POST("$C/feelings") suspend fun createFeeling(@Body body: JsonObject): Feeling
    @PATCH("$C/feelings/{id}") suspend fun updateFeeling(@Path("id") id: String, @Body body: JsonObject): Feeling
    @DELETE("$C/feelings/{id}") suspend fun deleteFeeling(@Path("id") id: String): Response<Unit>

    @GET("$C/thoughts") suspend fun thoughts(@Query("personId") personId: String): List<Thought>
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

    suspend fun feelings(personId: String) = api { service.feelings(personId) }
    suspend fun saveFeeling(id: String?, body: JsonObject) =
        write { if (id == null) service.createFeeling(body) else service.updateFeeling(id, body) }
    suspend fun deleteFeeling(id: String) = writeUnit { service.deleteFeeling(id) }

    suspend fun thoughts(personId: String) = api { service.thoughts(personId) }
    suspend fun saveThought(id: String?, body: JsonObject) =
        write { if (id == null) service.createThought(body) else service.updateThought(id, body) }
    suspend fun deleteThought(id: String) = writeUnit { service.deleteThought(id) }
}
