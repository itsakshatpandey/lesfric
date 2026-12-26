package dev.lesfric.feature.collect

import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import android.util.Log
import dev.lesfric.core.network.AccessTokens
import dev.lesfric.core.network.createRetrofit
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.ResponseBody
import org.json.JSONArray
import org.json.JSONObject
import retrofit2.Call
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Query
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.UUID

private interface CollectService {
    @POST("collect/events") fun events(@Body body: RequestBody): Call<ResponseBody>
    @GET("collect/day") fun day(@Query("date") date: String): Call<ResponseBody>
    @POST("collect/approve") fun approve(@Body body: RequestBody): Call<ResponseBody>
    @POST("collect/discard") fun discard(@Body body: RequestBody): Call<ResponseBody>
    @POST("collect/interaction") fun interaction(@Body body: RequestBody): Call<ResponseBody>
    @POST("collect/focus") fun focus(@Body body: RequestBody): Call<ResponseBody>
}

/**
 * Sends the device's log to the server and reads back what it made of it, signed in as the rest
 * of the app is. Every call blocks, so none may run on the main thread. Set up by the
 * application before any service or screen uses it.
 */
object Collect {
    private const val BATCH = 1000

    private lateinit var service: CollectService
    private lateinit var baseUrl: String
    private var onWrite: () -> Unit = {}

    fun install(url: String, tokens: AccessTokens, onWrite: () -> Unit) {
        baseUrl = url
        service = createRetrofit(url, tokens).create(CollectService::class.java)
        this.onWrite = onWrite
    }

    /** The website, where mapping and timer settings are. */
    val webPage get() = baseUrl.trimEnd('/').removeSuffix("/api/v1") + "/collect"

    private fun prefs(context: Context): SharedPreferences =
        context.getSharedPreferences("collect_sync", Context.MODE_PRIVATE)

    /** What went wrong last, or when it last worked. */
    fun status(context: Context): String = prefs(context).getString("status", null) ?: "Nothing sent yet"

    /** True when everything logged so far is on the server. */
    @Synchronized
    fun upload(context: Context): Boolean = try {
        send(context)
        val at = DateTimeFormatter.ofPattern("HH:mm").withZone(ZoneId.systemDefault()).format(Instant.now())
        prefs(context).edit().putString("status", "Sent at $at").apply()
        true
    } catch (e: Exception) {
        Log.w("Collect", "Upload failed", e)
        prefs(context).edit().putString("status", "Not sent: ${e.message}").apply()
        false
    }

    /** A day across all devices, or null if it can't be had right now. */
    fun day(date: LocalDate = LocalDate.now()): Day? = runCatching {
        dayOf(JSONObject(run(service.day(date.toString()))))
    }.getOrNull()

    fun approve(draft: Draft, title: String?, categoryId: String?, focus: Int) = write {
        service.approve(
            body(
                JSONObject().put("start", draft.start).put("end", draft.end)
                    .put("title", title ?: if (draft.taskId == null) draft.label else JSONObject.NULL)
                    .put("description", JSONObject.NULL)
                    .put("categoryId", if (draft.taskId == null) categoryId ?: JSONObject.NULL else JSONObject.NULL)
                    .put("taskId", draft.taskId ?: JSONObject.NULL)
                    .put("focus", focus)
                    // Time that entries already cover is left to them.
                    .put("freeOnly", draft.existing.isNotEmpty()),
            ),
        )
    }

    fun discard(draft: Draft) = write {
        service.discard(body(JSONObject().put("start", draft.start).put("end", draft.end)))
    }

    fun interaction(draft: Draft, personIds: List<String>, medium: String, summary: String) = write {
        service.interaction(
            body(
                JSONObject().put("start", draft.start).put("end", draft.end)
                    .put("personIds", JSONArray(personIds)).put("medium", medium)
                    .put("summary", summary.trim().ifEmpty { null } ?: JSONObject.NULL),
            ),
        )
    }

    /** Charges today's distraction to its time entries, or to those named. */
    fun applyFocus(entryIds: List<String>? = null) = write {
        val request = JSONObject().put("date", LocalDate.now().toString())
        entryIds?.let { request.put("entryIds", JSONArray(it)) }
        service.focus(body(request))
    }

    private fun write(call: () -> Call<ResponseBody>) {
        run(call())
        onWrite()
    }

    private fun body(json: JSONObject) = json.toString().toRequestBody("application/json".toMediaType())

    private fun run(call: Call<ResponseBody>): String {
        val response = call.execute()
        if (response.isSuccessful) return response.body()?.string().orEmpty()
        val message = runCatching {
            JSONObject(response.errorBody()!!.string()).getJSONObject("error").getString("message")
        }.getOrDefault("The server answered ${response.code()}")
        throw IOException(if (response.code() == 404) "Collect is not switched on at this server" else message)
    }

    private fun send(context: Context) {
        val prefs = prefs(context)
        val names = mutableMapOf<String, String>()
        val label = { app: String -> names.getOrPut(app) { TrackerService.labelOf(context, app) } }
        val device = JSONObject()
            .put("id", deviceId(context))
            .put("name", Build.MODEL.take(60))
            .put("platform", "android")
        // Read before the files, so it never claims more than has been sent.
        val upTo = context.getSharedPreferences("collect", Context.MODE_PRIVATE)
            .getLong("usage_position", System.currentTimeMillis())
        fun post(events: JSONArray) {
            run(service.events(body(JSONObject().put("device", device).put("upTo", upTo).put("events", events))))
        }
        val files = File(context.filesDir, "collect-log").listFiles().orEmpty().sortedBy { it.name }
        for (file in files) {
            val key = "read:${file.name}"
            var position = prefs.getLong(key, 0)
            while (position < file.length()) {
                val (lines, next) = linesFrom(file, position, BATCH)
                if (next == position) break
                val events = JSONArray()
                for (line in lines) {
                    val row = runCatching { JSONObject(line) }.getOrNull() ?: continue
                    uploadRow(row, label)?.let { events.put(it) }
                }
                post(events)
                position = next
                prefs.edit().putLong(key, position).commit()
            }
        }
        // With nothing new, this still says how far the device has read.
        post(JSONArray())
    }

    /** Up to `limit` whole lines from `position`, and where the next read starts. */
    private fun linesFrom(file: File, position: Long, limit: Int): Pair<List<String>, Long> =
        RandomAccessFile(file, "r").use { raw ->
            raw.seek(position)
            val bytes = ByteArray(minOf(file.length() - position, 512L * 1024).toInt())
            raw.readFully(bytes)
            val lines = mutableListOf<String>()
            var from = 0
            for (i in bytes.indices) {
                if (bytes[i] != '\n'.code.toByte()) continue
                lines += String(bytes, from, i - from)
                from = i + 1
                if (lines.size == limit) break
            }
            lines to position + from
        }

    private fun deviceId(context: Context): String {
        prefs(context).getString("device", null)?.let { return it }
        return UUID.randomUUID().toString().also { prefs(context).edit().putString("device", it).commit() }
    }

    /** Stops tracking, when the user signs out. */
    fun stop(context: Context) {
        context.stopService(android.content.Intent(context, TrackerService::class.java))
    }
}
