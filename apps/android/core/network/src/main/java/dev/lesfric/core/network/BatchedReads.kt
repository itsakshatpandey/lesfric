package dev.lesfric.core.network

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import java.util.concurrent.CompletableFuture

/**
 * Reads asked for at the same moment, which is what opening a screen does, go to the server's
 * `/batch` in one request. The first of them waits briefly, sends them all and hands out the
 * answers. If that doesn't work, each one asks for itself.
 */
internal object BatchedReads : Interceptor {
    private const val MARK = "/api/v1/reflect/"
    private const val MAX = 30
    private const val WAIT_MS = 15L
    private val JSON_TYPE = "application/json".toMediaType()

    /**
     * Lists that seldom change. They are asked for one by one, so that the client can say which
     * copy it has and be told "304, unchanged" instead of being sent it again.
     */
    private val REVALIDATED = Regex(".*/api/v1/reflect/(commit/(tasks|goals)|chronicle/categories|capture/feeling-types)")

    private class Answer(val status: Int, val body: String, val from: Response)
    private class Queued(val path: String) {
        val answer = CompletableFuture<Answer?>()
    }

    /** One open batch per server and account. */
    private val open = HashMap<String, MutableList<Queued>>()

    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val url = request.url.toString()
        val at = url.indexOf(MARK)
        // Pictures are bytes, which the JSON batch can't carry.
        if (request.method != "GET" || at < 0 || url.endsWith("/file") || REVALIDATED.matches(request.url.encodedPath)) {
            return chain.proceed(request)
        }

        val api = url.substring(0, at) + "/api/v1"
        val key = api + "\n" + request.header("Authorization")
        val mine = Queued(url.substring(api.length))
        var leading = false
        val batch = synchronized(open) {
            val current = open[key]?.takeIf { it.size < MAX }
            val list = current ?: mutableListOf<Queued>().also {
                open[key] = it
                leading = true
            }
            list.add(mine)
            list
        }
        if (leading) lead(chain, request, api, key, batch)

        val answer = mine.answer.join() ?: return chain.proceed(request)
        return Response.Builder()
            .request(request)
            .protocol(answer.from.protocol)
            .code(answer.status)
            .message("")
            .body(answer.body.toResponseBody(JSON_TYPE))
            .build()
    }

    /** Sends the batch. Every future in it is completed on the way out, whatever happens. */
    private fun lead(chain: Interceptor.Chain, request: Request, api: String, key: String, batch: MutableList<Queued>) {
        try {
            Thread.sleep(WAIT_MS)
            val reads = synchronized(open) {
                if (open[key] === batch) open.remove(key)
                batch.toList()
            }
            if (reads.size < 2) return
            val body = buildJsonObject { put("paths", JsonArray(reads.map { JsonPrimitive(it.path) })) }
            chain.proceed(
                request.newBuilder().url("$api/batch").post(body.toString().toRequestBody(JSON_TYPE)).build(),
            ).use { response ->
                if (!response.isSuccessful) return
                val answers = json.parseToJsonElement(response.body?.string().orEmpty()).jsonArray
                reads.zip(answers).forEach { (read, element) ->
                    val o = element.jsonObject
                    read.answer.complete(Answer(o.getValue("status").jsonPrimitive.int, o.getValue("body").toString(), response))
                }
            }
        } finally {
            synchronized(open) { if (open[key] === batch) open.remove(key) }
            synchronized(open) { batch.toList() }.forEach { it.answer.complete(null) }
        }
    }
}
