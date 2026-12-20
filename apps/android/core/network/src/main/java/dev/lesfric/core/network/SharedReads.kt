package dev.lesfric.core.network

import okhttp3.Interceptor
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap

/**
 * Several parts of a screen often want the same thing as it opens, some of them a moment after
 * the others: identical reads that overlap, or come within [KEEP_MS] of an answer, share one
 * request. A write forgets them all, so nothing from before it is handed out again.
 */
internal object SharedReads : Interceptor {
    private const val KEEP_MS = 3_000L

    private class Answer(val response: Response, val body: ByteArray) {
        val at = System.nanoTime()
        fun isOld() = System.nanoTime() - at > KEEP_MS * 1_000_000
    }

    private val reading = ConcurrentHashMap<String, CompletableFuture<Answer?>>()

    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        if (request.method != "GET") {
            reading.clear()
            try {
                return chain.proceed(request)
            } finally {
                reading.clear()
            }
        }
        // The token is part of the key, so one account is never handed another's answer.
        val key = "${request.url}\n${request.header("Authorization")}"
        reading.values.removeIf { it.getNow(null)?.isOld() == true }
        val mine = CompletableFuture<Answer?>()
        val other = reading.putIfAbsent(key, mine)
        if (other != null) {
            // Null when that request failed or was cancelled: then this one asks for itself.
            val shared = other.join() ?: return chain.proceed(request)
            return shared.response.newBuilder()
                .request(request)
                .body(shared.body.toResponseBody(shared.response.body?.contentType()))
                .build()
        }
        try {
            val response = chain.proceed(request)
            val type = response.body?.contentType()
            val body = response.body?.bytes() ?: ByteArray(0)
            val copy = response.newBuilder().body(body.toResponseBody(type)).build()
            if (response.isSuccessful) mine.complete(Answer(copy, body))
            return copy
        } finally {
            // A good answer stays for the next one who asks. Anything else is dropped.
            if (mine.complete(null)) reading.remove(key, mine)
        }
    }
}
