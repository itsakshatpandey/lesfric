package dev.lesfric.core.network

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.Authenticator
import okhttp3.Dispatcher
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.Route
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.io.IOException
import java.util.concurrent.TimeUnit

val json = Json {
    ignoreUnknownKeys = true
    explicitNulls = true
    encodeDefaults = true
}

/** An error from the API, in the shape `{ error: { code, message, details } }`. */
class ApiError(val status: Int, val code: String, override val message: String, val details: JsonElement?) : Exception(message) {
    /** `details.reason`, set on most 409s. */
    val reason: String? get() = (details as? JsonObject)?.get("reason")?.jsonPrimitive?.contentOrNull

    /** Field-level validation messages, if any. */
    val issues: List<String>
        get() = ((details as? JsonObject)?.get("issues") as? JsonArray).orEmpty().mapNotNull { issue ->
            val o = issue as? JsonObject ?: return@mapNotNull null
            val path = (o["path"] as? JsonArray)?.joinToString(".") { it.jsonPrimitive.content }.orEmpty()
            val msg = o["message"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
            if (path.isEmpty()) msg else "$path: $msg"
        }

    /** What to show the user: the message plus any field issues. */
    val display: String get() = (listOf(message) + issues).joinToString("\n")
}

/** Runs a call and turns transport and HTTP failures into [ApiError]. */
suspend fun <T> api(call: suspend () -> T): T = try {
    call()
} catch (e: HttpException) {
    throw parseError(e.code(), e.response()?.errorBody()?.string())
} catch (e: IOException) {
    throw ApiError(0, "NETWORK", "Can't reach the server. Is the API running?", null)
}

private fun parseError(status: Int, body: String?): ApiError = try {
    val error = json.parseToJsonElement(body.orEmpty()).jsonObject.getValue("error").jsonObject
    ApiError(status, error.getValue("code").jsonPrimitive.content, error.getValue("message").jsonPrimitive.content, error["details"])
} catch (e: Exception) {
    ApiError(status, "UNKNOWN", "The server returned an unexpected response", null)
}

fun Throwable.displayMessage(): String = (this as? ApiError)?.display ?: (message ?: "Something went wrong")

/** Supplies bearer tokens to [createRetrofit]. */
interface AccessTokens {
    fun current(): String?
    /** Obtains a new access token, or null if the user has to sign in again. */
    suspend fun refresh(): String?
}

/** Shared by every client. A screen's reads all have to be under way at once to be batched. */
private val dispatcher = Dispatcher().apply { maxRequestsPerHost = 64 }

/**
 * A JSON Retrofit instance. With [tokens], requests carry the bearer token, and a 401
 * triggers one refresh and retry.
 */
fun createRetrofit(baseUrl: String, tokens: AccessTokens? = null, readSeconds: Long = 20): Retrofit {
    val client = OkHttpClient.Builder().connectTimeout(10, TimeUnit.SECONDS).readTimeout(readSeconds, TimeUnit.SECONDS)
        .addInterceptor(ServerAddress.interceptor)
        .dispatcher(dispatcher)
        .cache(Remembered.http.takeIf { tokens != null })
    if (tokens != null) {
        // Before the token, which there may not be one of yet, or no way to get one.
        client.addInterceptor(Remembered.interceptor)
        client.addInterceptor { chain ->
            val token = tokens.current() ?: tokens.refreshNow()
            val request = chain.request().newBuilder()
            if (token != null) request.header("Authorization", "Bearer $token")
            chain.proceed(request.build())
        }
        client.addInterceptor(SharedReads)
        client.addInterceptor(BatchedReads)
        client.authenticator(RefreshAuthenticator(tokens))
    }
    return retrofitOver(client.build(), baseUrl)
}

internal fun retrofitOver(client: OkHttpClient, baseUrl: String): Retrofit = Retrofit.Builder()
    .baseUrl(baseUrl.trimEnd('/') + "/")
    // Called on the thread that asks, which is what tells whether to only look at what is remembered.
    .callFactory { client.newCall(Remembered.mark(it)) }
    .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
    .build()

/** OkHttp passes on only an [IOException]: anything else brings the app down. */
private fun AccessTokens.refreshNow(): String? = try {
    runBlocking { refresh() }
} catch (e: ApiError) {
    throw IOException(e.message, e)
}

private class RefreshAuthenticator(private val tokens: AccessTokens) : Authenticator {
    override fun authenticate(route: Route?, response: Response): Request? {
        if (response.priorResponse != null) return null // already retried once
        val sent = response.request.header("Authorization")?.removePrefix("Bearer ")
        // Another request may have refreshed while this one was in flight.
        val fresh = tokens.current()?.takeIf { it != sent } ?: tokens.refreshNow() ?: return null
        return response.request.newBuilder().header("Authorization", "Bearer $fresh").build()
    }
}
