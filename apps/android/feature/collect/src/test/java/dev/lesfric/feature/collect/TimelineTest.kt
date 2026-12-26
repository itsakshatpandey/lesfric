package dev.lesfric.feature.collect

import org.junit.Assert.assertEquals
import org.junit.Test

class TimelineTest {
    private val rows = listOf(
        LogRow(1, "open", app = "a", screen = "x.Main"),
        LogRow(2, "pause", app = "a"),
        LogRow(3, "open", app = "a", screen = "x.Detail"),
        LogRow(4, "screen_off"),
        LogRow(5, "open", app = "a"),
        LogRow(6, "site", app = "a", site = "example.com"),
    )

    @Test
    fun shortFormShowsAnAppOnceUntilTheScreenGoesOff() {
        assertEquals(
            listOf(1L to "A", 4L to "— screen off —", 5L to "A", 6L to "A · example.com"),
            timeline(rows, every = false) { it.uppercase() },
        )
    }

    @Test
    fun everyRowKeepsEachLogRow() {
        val lines = timeline(rows, every = true) { it }
        assertEquals(rows.size, lines.size)
        assertEquals("open  a  Main", lines.first().second)
    }
}
