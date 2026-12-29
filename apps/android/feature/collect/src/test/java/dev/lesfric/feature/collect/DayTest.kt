package dev.lesfric.feature.collect

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DayTest {
    @Test
    fun distractionsAreRecognised() {
        assertEquals("Insta", distractionName("com.instagram.android"))
        assertEquals("YouTube", distractionName("m.youtube.com"))
        assertEquals("X", distractionName("x.com"))
        assertNull(distractionName("com.whatsapp"))
        assertNull(distractionName("dropbox.com"))
    }

    @Test
    fun focusCountsTwoDevicesAtOnceOnce() {
        val min = 60_000L
        val entry = Affected(
            "e", "Work", 0, 60 * min, null, 70,
            listOf(
                Distraction("Instagram", 600, 0, at = listOf(20 * min to 30 * min)),
                Distraction("YouTube", 300, 0, at = listOf(40 * min to 45 * min)),
                Distraction("Reddit", 360, 0, at = listOf(42 * min to 48 * min)),
            ),
        )
        assertEquals(70, entry.focusWith(setOf("Instagram", "YouTube", "Reddit")))
        assertEquals(73, entry.focusWith(setOf("Instagram", "Reddit")))
        assertEquals(100, entry.focusWith(emptySet()))
    }

    @Test
    fun lengthsRead() {
        assertEquals("9m", length(540))
        assertEquals("1h 05m", length(3900))
    }

    private fun draft(device: String, from: String, to: String) = Draft(
        "2026-12-27T${from}:00.000Z", "2026-12-27T${to}:00.000Z", "Work", null, null, null, 100, false,
        emptyList(), emptyList(), emptyList(), false, device,
    )

    @Test
    fun draftsJoinAndSplitOnTheirOwnDevice() {
        val a = draft("laptop", "09:00", "10:00")
        val b = draft("phone", "09:30", "10:30")
        val c = draft("laptop", "10:00", "11:00")
        assertEquals(listOf(b), rivals(listOf(a, b, c), a))
        val joined = applyEdits(listOf(a, b, c), listOf(Edit.Join(a.key)))
        assertEquals(listOf(c.end, b.end), joined.map { it.end })
        val split = applyEdits(listOf(a), listOf(Edit.Split(a.key, a.from + 600_000)))
        assertEquals(listOf(600_000L, 3_000_000L), split.map { it.to - it.from })
    }
}
