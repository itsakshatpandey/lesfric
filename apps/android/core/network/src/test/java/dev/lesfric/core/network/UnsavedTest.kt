package dev.lesfric.core.network

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonObject
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import retrofit2.http.GET
import retrofit2.http.Query
import java.io.File
import java.io.IOException

@Serializable
private data class Thing(val id: String, val name: String, val done: Boolean = false)

@Serializable
private data class Planned(val id: String, val date: String, val task: Thing)

private interface Service {
    @GET("reflect/things") suspend fun things(@Query("from") from: String? = null, @Query("to") to: String? = null): List<Thing>
    @GET("reflect/plans") suspend fun plans(): List<Planned>
}

class UnsavedTest {
    private var server = listOf(Thing("a", "First"))
    private var plans = listOf(Planned("p", "2026-12-30", Thing("a", "First")))
    private var asked = 0
    @Volatile private var down = false
    @Volatile private var slow = 0L

    private val service = retrofitOver(
        OkHttpClient.Builder().addInterceptor(Remembered.interceptor).addInterceptor { chain ->
            asked++
            // What it said when it was asked, however long that takes to arrive.
            val text = if ("plans" in chain.request().url.encodedPath) json.encodeToString(plans) else json.encodeToString(server)
            Thread.sleep(slow)
            if (down) throw IOException("down")
            Response.Builder().request(chain.request()).protocol(Protocol.HTTP_1_1).code(200).message("").body(text.toResponseBody()).build()
        }.build(),
        "http://localhost/api/v1/",
    ).create(Service::class.java)

    private val file = File.createTempFile("answers", null)

    @Before fun start() = runBlocking {
        Unsaved.scope = CoroutineScope(SupervisorJob() + Dispatchers.Unconfined)
        file.delete()
        Remembered.keepIn(file)
        Remembered.openFor("me")
    }

    @After fun end() {
        Unsaved.clear()
        Remembered.forget()
    }

    private suspend fun seen() = Remembered.recall { service.things() }
    private fun draw(name: String) = { id: String ->
        joins(json.encodeToJsonElement(Thing(id, name)).jsonObject) { it.path == "reflect/things" }
    }

    @Test fun remembersWithoutAsking() = runBlocking {
        assertNull(seen())
        service.things()
        assertEquals(1, asked)
        assertEquals(server, seen())
        assertNull(Remembered.recall { service.things(from = "2026-01-01") })
        assertEquals(1, asked)
    }

    @Test fun newThingShowsAtOnceAndOnlyOnce() = runBlocking {
        service.things()
        val answer = CompletableDeferred<Unit>()
        Unsaved.add("Second", draw("Second")) {
            answer.await()
            server = listOf(Thing("b", "Second")) + server
            "b"
        }
        assertEquals(listOf("Second", "First"), seen()?.map { it.name })
        assertTrue(isNew(seen()!!.first().id))
        // The server's own answers have it laid over them too.
        assertEquals(2, service.things().size)
        answer.complete(Unit)
        assertEquals(emptyList<Unsaved.Item>(), Unsaved.items.value)
        assertEquals(listOf("b", "a"), seen()?.map { it.id })
        assertEquals(listOf("b", "a"), service.things().map { it.id })
        assertEquals(listOf("b", "a"), seen()?.map { it.id })
    }

    @Test fun refusedNewThingStaysAndCanBeRetried() = runBlocking {
        service.things()
        var refuse = true
        Unsaved.add("Second", draw("Second")) { if (refuse) throw ApiError(400, "X", "Refused", null) else "b" }
        assertEquals("Refused", Unsaved.items.value.single().error)
        assertEquals(2, seen()?.size)
        refuse = false
        Unsaved.retry(Unsaved.items.value.single())
        assertEquals(listOf("b", "a"), seen()?.map { it.id })
        assertTrue(Unsaved.items.value.isEmpty())
    }

    @Test fun discardTakesItAway() = runBlocking {
        service.things()
        Unsaved.add("Second", draw("Second")) { throw ApiError(0, "NETWORK", "Can't", null) }
        Unsaved.discard(Unsaved.items.value.single())
        assertEquals(server, seen())
        assertTrue(Unsaved.items.value.isEmpty())
    }

    @Test fun changeShowsAndIsUndoneWhenRefused() = runBlocking {
        service.things()
        service.plans()
        val answer = CompletableDeferred<Unit>()
        Unsaved.change("Tick", "a", withFields("a", mapOf("done" to JsonPrimitive(true), "nothing" to JsonPrimitive(1)))) {
            answer.await()
            throw ApiError(400, "X", "Refused", null)
        }
        assertTrue(seen()!!.single().done)
        // Also where it is part of something else.
        assertTrue(Remembered.recall { service.plans() }!!.single().task.done)
        answer.complete(Unit)
        assertEquals(false, seen()!!.single().done)
        assertEquals("Refused", Unsaved.items.value.single().error)
    }

    @Test fun deletingTakesItsPlansAlong() = runBlocking {
        service.things()
        service.plans()
        Unsaved.change("Delete", "a", without("a")) { }
        assertEquals(emptyList<Thing>(), seen())
        assertEquals(emptyList<Planned>(), Remembered.recall { service.plans() })
    }

    @Test fun readThatWasOnItsWayDoesNotBringTheOldBack() = runBlocking {
        service.things()
        slow = 300
        val late = launch(Dispatchers.IO) { service.things() }
        delay(100)
        slow = 0
        Unsaved.change("Rename", "a", withFields("a", mapOf("name" to JsonPrimitive("New name")))) { server = listOf(Thing("a", "New name")) }
        late.join()
        assertEquals("New name", seen()!!.single().name)
    }

    @Test fun changesToOneThingGoInOrder() = runBlocking {
        service.things()
        val sent = mutableListOf<String>()
        val first = CompletableDeferred<Unit>()
        for (name in listOf("One", "Two")) {
            Unsaved.change(name, "a", withFields("a", mapOf("name" to JsonPrimitive(name)))) {
                if (name == "One") first.await()
                sent += name
            }
        }
        assertEquals("Two", seen()!!.single().name)
        first.complete(Unit)
        assertEquals(listOf("One", "Two"), sent)
        assertEquals("Two", seen()!!.single().name)
    }

    @Test fun showsWhatIsRememberedWhileTheServerIsDown() = runBlocking {
        service.things()
        down = true
        val shown = mutableListOf<List<Thing>>()
        val errors = mutableListOf<String?>()
        val screen = launch { keepShowing({ api { service.things() } }, { shown += it }, { errors += it }) }
        withTimeout(3_000) { while (errors.isEmpty()) delay(10) }
        assertEquals(server, shown.last())
        assertTrue(errors.single()!!.startsWith("Can't reach"))
        // A change made meanwhile shows without anyone asking again.
        Unsaved.add("Second", draw("Second")) { CompletableDeferred<String>().await() }
        withTimeout(3_000) { while (shown.last().size < 2) delay(10) }
        screen.cancelAndJoin()
    }

    @Test fun keptForTheNextStartOfTheSameAccount() = runBlocking {
        service.things("2026-01-01", "2026-01-02")
        delay(5_500)
        assertTrue(file.exists())
        // As a new start would find it.
        val copy = file.readBytes()
        Remembered.forget()
        assertTrue(!file.exists())
        file.writeBytes(copy)
        Remembered.openFor("me")
        assertEquals(server, Remembered.recall { service.things("2026-01-01", "2026-01-02") })
        assertEquals(1, asked)
        Remembered.openFor("someone else")
        assertNull(Remembered.recall { service.things("2026-01-01", "2026-01-02") })
    }
}
