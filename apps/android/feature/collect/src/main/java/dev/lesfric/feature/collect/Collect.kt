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
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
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
    @GET("reflect/chronicle/timer") fun timer(): Call<ResponseBody>
    @GET("reflect/chronicle/categories") fun categories(): Call<ResponseBody>
    @GET("reflect/chronicle/entries") fun entries(@Query("from") from: String, @Query("to") to: String): Call<ResponseBody>
    @PATCH("reflect/chronicle/entries/{id}") fun updateEntry(@Path("id") id: String, @Body body: RequestBody): Call<ResponseBody>
    @GET("collect/day") fun day(@Query("date") date: String): Call<ResponseBody>
    @GET("collect/live") fun live(): Call<ResponseBody>
    @POST("collect/approve") fun approve(@Body body: RequestBody): Call<ResponseBody>
    @POST("collect/discard") fun discard(@Body body: RequestBody): Call<ResponseBody>
    @POST("collect/interaction") fun interaction(@Body body: RequestBody): Call<ResponseBody>
    @POST("collect/focus") fun focus(@Body body: RequestBody): Call<ResponseBody>
    @PUT("collect/activity") fun activity(@Body body: RequestBody): Call<ResponseBody>
    @DELETE("collect/activity/{id}") fun deleteActivity(@Path("id") id: String): Call<ResponseBody>
    @POST("collect/stop") fun stop(@Body body: RequestBody): Call<ResponseBody>
    @PUT("collect/start") fun start(@Body body: RequestBody): Call<ResponseBody>
    @PUT("collect/allow") fun allow(@Body body: RequestBody): Call<ResponseBody>
    @DELETE("collect/discarded/{id}") fun restore(@Path("id") id: String): Call<ResponseBody>
    @GET("collect/rules") fun rules(): Call<ResponseBody>
    @PUT("collect/rules") fun saveRule(@Body body: RequestBody): Call<ResponseBody>
    @DELETE("collect/rules/{id}") fun deleteRule(@Path("id") id: String): Call<ResponseBody>
    @GET("collect/apps") fun apps(): Call<ResponseBody>
    @GET("collect/settings") fun settings(): Call<ResponseBody>
    @PUT("collect/settings") fun saveSettings(@Body body: RequestBody): Call<ResponseBody>
}

/**
 * Sends the device's log to the server and reads back what it made of it, signed in as the rest
 * of the app is. Every call blocks, so none may run on the main thread. Set up by the
 * application before any service or screen uses it.
 */
object Collect {
    private const val BATCH = 1000
    private const val KEPT_DAYS = 14

    private lateinit var service: CollectService
    private lateinit var baseUrl: String
    private var onWrite: () -> Unit = {}

    fun install(url: String, tokens: AccessTokens, onWrite: () -> Unit) {
        baseUrl = url
        service = createRetrofit(url, tokens).create(CollectService::class.java)
        this.onWrite = onWrite
    }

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
    fun day(context: Context, date: LocalDate = LocalDate.now()): Day? = runCatching {
        val text = run(service.day(date.toString()))
        val day = dayOf(JSONObject(text))
        runCatching { keep(context, date, text) }
        day
    }.getOrNull()

    /** The timers running now, or null if they can't be had right now. */
    fun lives(): List<Live>? = runCatching {
        JSONArray(run(service.live())).let { list -> (0 until list.length()).map { liveOf(list.getJSONObject(it)) } }
    }.getOrNull()

    private fun kept(context: Context) = File(context.cacheDir, "collect-days")

    /** A day as the server last gave it, to show until it answers again. */
    fun lastDay(context: Context, date: LocalDate): Day? = runCatching {
        dayOf(JSONObject(File(kept(context), "$date.json").readText()))
    }.getOrNull()

    @Synchronized
    private fun keep(context: Context, date: LocalDate, text: String) {
        val folder = kept(context).apply { mkdirs() }
        // Written beside it first, so that a reader never finds half of one.
        val fresh = File(folder, "$date.tmp")
        fresh.writeText(text)
        fresh.renameTo(File(folder, "$date.json"))
        folder.listFiles().orEmpty().sortedByDescending { it.lastModified() }.drop(KEPT_DAYS).forEach { it.delete() }
    }

    /**
     * What is being worked on by the user's own word: the running timer, else a stretch they
     * named or linked to a task. Null if neither, or if it is leisure.
     */
    fun workingOn(lives: List<Live>): String? = runCatching {
        val leisure: Set<String?> = JSONArray(run(service.categories())).let { list ->
            (0 until list.length()).map { list.getJSONObject(it) }.filter { it.optBoolean("leisure") }.map { it.getString("id") }.toSet()
        }
        val entry = JSONObject(run(service.timer())).optJSONObject("entry")
        if (entry != null) {
            fun text(json: JSONObject?, name: String) = json?.takeUnless { it.isNull(name) }?.optString(name).orEmpty().ifEmpty { null }
            if (text(entry, "categoryId") in leisure) null
            else text(entry, "title") ?: text(entry.optJSONObject("task"), "name") ?: "your timer"
        } else {
            lives.firstOrNull { (it.activityId != null || it.taskId != null) && it.categoryId !in leisure }?.label
        }
    }.getOrNull()

    fun approve(
        draft: Draft,
        title: String?,
        categoryId: String?,
        focus: Int,
        personIds: List<String> = emptyList(),
        /** Keeps all of it and cuts its time out of the entries already there. */
        trimEntries: Boolean = false,
    ) = write {
        val notes = describeDetours(draft.detours)
        val request = JSONObject().put("start", draft.start).put("end", draft.end)
            .put("title", title ?: if (draft.taskId == null) draft.label else JSONObject.NULL)
            .put("description", notes.ifEmpty { null } ?: JSONObject.NULL)
            .put("categoryId", if (draft.taskId == null) categoryId ?: JSONObject.NULL else JSONObject.NULL)
            .put("taskId", draft.taskId ?: JSONObject.NULL)
            .put("focus", focus)
            // Time that entries already cover is left to them.
            .put("freeOnly", draft.existing.isNotEmpty() && !trimEntries)
        if (trimEntries) request.put("trimEntries", true)
        if (draft.deviceId.isNotEmpty()) request.put("device", draft.deviceId)
        if (personIds.isNotEmpty()) request.put("personIds", JSONArray(personIds))
        service.approve(body(request))
    }

    /** The task an entry is on, or null if it is on none. */
    fun entryTask(date: LocalDate, entryId: String): String? {
        val entries = JSONArray(run(service.entries(date.toString(), date.toString())))
        val entry = (0 until entries.length()).map { entries.getJSONObject(it) }.firstOrNull { it.getString("id") == entryId }
        return entry?.optJSONObject("task")?.getString("id")
    }

    /** Links an entry that is already logged to a task, or with null takes it off its task. */
    fun linkTask(entryId: String, taskId: String?) = write {
        service.updateEntry(entryId, body(JSONObject().put("taskId", taskId ?: JSONObject.NULL)))
    }

    fun discard(draft: Draft) = write {
        val request = JSONObject().put("start", draft.start).put("end", draft.end)
        if (draft.deviceId.isNotEmpty()) request.put("device", draft.deviceId)
        service.discard(body(request))
    }

    fun restore(id: String) = write { service.restore(id) }

    /** Says what a device is being used for, from [live]'s start until its timer ends. */
    fun setActivity(live: Live, title: String, categoryId: String?, taskId: String?) = write {
        service.activity(
            body(
                JSONObject().put("device", live.deviceId).put("start", live.start).put("title", title)
                    .put("categoryId", if (taskId == null) categoryId ?: JSONObject.NULL else JSONObject.NULL)
                    .put("taskId", taskId ?: JSONObject.NULL)
                    // What was in front when this was first said is the activity itself.
                    .put("labels", JSONArray(if (live.activityId == null && live.matched) listOf(live.label) else emptyList<String>())),
            ),
        )
    }

    fun deleteActivity(id: String) = write { service.deleteActivity(id) }

    /** Ends a device's running timer now; what comes next starts a new one. */
    fun stopTimer(device: String) = write { service.stop(body(JSONObject().put("device", device))) }

    /** Ends a device's timer at an earlier moment. */
    fun stopTimerAt(device: String, at: Instant) = write {
        service.stop(body(JSONObject().put("device", device).put("at", at.toString())))
    }

    /** Moves where a running timer begins. Later than the device saw, what is before becomes a draft of its own. */
    fun moveStart(live: Live, at: Instant) {
        val own = Instant.parse(live.ownStart)
        fun from(moment: Instant) = service.start(
            body(JSONObject().put("device", live.deviceId).put("own", live.ownStart).put("from", moment.toString())),
        )
        if (!at.isAfter(own)) {
            write { from(at) }
        } else {
            write { from(own) }
            stopTimerAt(live.deviceId, at)
        }
    }

    /** Ends an entry that is already logged sooner. */
    fun cutEntry(entryId: String, end: Instant) = write {
        service.updateEntry(entryId, body(JSONObject().put("end", end.toString())))
    }

    /**
     * Leaves [labels] out of the distraction over a stretch. An empty list counts them all.
     * [counted] do count, whatever was chosen for part of the stretch before.
     */
    fun allow(device: String?, start: String, end: String?, labels: List<String>, counted: List<String> = emptyList()) = write {
        service.allow(
            body(
                JSONObject().put("device", device ?: JSONObject.NULL).put("start", start)
                    .put("end", end ?: JSONObject.NULL).put("labels", JSONArray(labels))
                    .put("counted", JSONArray(counted)),
            ),
        )
    }

    fun rules(): List<Rule> = JSONArray(run(service.rules())).let { list ->
        (0 until list.length()).map { ruleOf(list.getJSONObject(it)) }
    }

    fun apps(): List<AppUse> = JSONArray(run(service.apps())).let { list ->
        (0 until list.length()).map {
            val app = list.getJSONObject(it)
            AppUse(app.getString("by"), app.getString("value"), app.getString("label"), app.getLong("minutes"))
        }
    }

    fun saveRule(rule: Rule) = write { service.saveRule(body(ruleJson(rule))) }

    fun deleteRule(id: String) = write { service.deleteRule(id) }

    fun settings(): TimerSettings = JSONObject(run(service.settings())).let {
        TimerSettings(it.getInt("confirmMinutes"), it.getDouble("returnMinutes"), it.getInt("idleMinutes"))
    }

    fun saveSettings(settings: TimerSettings) = write {
        service.saveSettings(
            body(
                JSONObject().put("confirmMinutes", settings.confirmMinutes)
                    .put("returnMinutes", settings.returnMinutes).put("idleMinutes", settings.idleMinutes),
            ),
        )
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

    /** Charges a day's distraction to its time entries, or to those named. */
    fun applyFocus(date: LocalDate, entryIds: List<String>? = null) = write {
        val request = JSONObject().put("date", date.toString())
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

    fun deviceId(context: Context): String {
        prefs(context).getString("device", null)?.let { return it }
        return UUID.randomUUID().toString().also { prefs(context).edit().putString("device", it).commit() }
    }

    /** Stops tracking, when the user signs out, and forgets what was shown. */
    fun stop(context: Context) {
        kept(context).deleteRecursively()
        context.stopService(android.content.Intent(context, TrackerService::class.java))
    }
}
