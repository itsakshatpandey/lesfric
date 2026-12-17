package dev.lesfric.core.network

import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Interceptor

/**
 * The server the app talks to, when the user has picked one other than the one it was
 * built with. Read on every request, so changing it takes effect at once.
 */
object ServerAddress {
    @Volatile private var override: HttpUrl? = null

    /**
     * Accepts "192.168.1.20", "192.168.1.20:4000" or "http://192.168.1.20:4000". Blank goes
     * back to the built-in address. Returns false, changing nothing, if it can't be read.
     */
    fun set(input: String): Boolean {
        val text = input.trim().trimEnd('/')
        if (text.isEmpty()) {
            override = null
            return true
        }
        val hasScheme = "://" in text
        val url = (if (hasScheme) text else "http://$text").toHttpUrlOrNull() ?: return false
        val hasPort = Regex(""":\d+$""").containsMatchIn(text)
        override = if (hasScheme || hasPort) url else url.newBuilder().port(4000).build()
        return true
    }

    /** "host:port" of the chosen server, or null when using the built-in one. */
    fun current(): String? = override?.let { "${it.host}:${it.port}" }

    internal val interceptor = Interceptor { chain: Interceptor.Chain ->
        val request = chain.request()
        val to = override
        val routed = if (to == null) request else request.newBuilder()
            .url(request.url.newBuilder().scheme(to.scheme).host(to.host).port(to.port).build())
            .build()
        chain.proceed(routed)
    }
}
