package dev.lesfric.feature.reflect.album

import dev.lesfric.core.network.ApiError
import dev.lesfric.core.network.api
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.ResponseBody
import retrofit2.Retrofit
import retrofit2.create
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query
import retrofit2.http.Streaming

@Serializable
data class Photo(val id: String, val kind: String, val targetId: String, val createdAt: String)

private interface AlbumApi {
    @GET("reflect/album/photos")
    suspend fun list(@Query("kind") kind: String, @Query("targetId") targetId: String): List<Photo>

    @GET("reflect/album/days/{date}")
    suspend fun day(@Path("date") date: String): List<Photo>

    @POST("reflect/album/photos")
    suspend fun add(@Query("kind") kind: String, @Query("targetId") targetId: String, @Query("date") date: String?, @Body bytes: RequestBody): Photo

    @Streaming
    @GET("reflect/album/photos/{id}/file")
    suspend fun file(@Path("id") id: String): ResponseBody

    @DELETE("reflect/album/photos/{id}")
    suspend fun delete(@Path("id") id: String)
}

class AlbumRepository(retrofit: Retrofit) {
    private val service = retrofit.create<AlbumApi>()
    private val changes = MutableStateFlow(0)
    val revision = changes.asStateFlow()

    /** Something may have changed elsewhere; fetch again. */
    fun invalidate() = changes.update { it + 1 }

    suspend fun photos(kind: String, targetId: String): List<Photo> = api { service.list(kind, targetId) }

    /** Every picture of a day, wherever it was added from. */
    suspend fun day(date: String): List<Photo> = api { service.day(date) }

    /** [date] is the day a person's or a goal's picture is for. */
    suspend fun add(kind: String, targetId: String, date: String?, bytes: ByteArray, type: String) {
        if (bytes.size > MAX_BYTES) throw ApiError(413, "TOO_LARGE", "That picture is over 20 MB", null)
        api { service.add(kind, targetId, date, bytes.toRequestBody(type.toMediaType())) }
        changes.update { it + 1 }
    }

    suspend fun bytes(id: String): ByteArray = api { service.file(id).use { body -> withContext(Dispatchers.IO) { body.bytes() } } }

    suspend fun delete(id: String) {
        api { service.delete(id) }
        changes.update { it + 1 }
    }

    companion object {
        const val MAX_BYTES = 20 * 1024 * 1024
    }
}
