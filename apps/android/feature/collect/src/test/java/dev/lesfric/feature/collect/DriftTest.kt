package dev.lesfric.feature.collect

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DriftTest {
    private val minute = 60_000L

    @Test
    fun nudgesAfterAWhileAndThenHoldsBack() {
        val drift = Drift()
        assertFalse(drift.tick(true, 0))
        assertFalse(drift.tick(true, 2 * minute))
        assertTrue(drift.tick(true, 3 * minute))
        assertFalse(drift.tick(true, 4 * minute))
        assertTrue(drift.tick(true, 13 * minute))
    }

    @Test
    fun goingBackStartsTheCountAgain() {
        val drift = Drift()
        drift.tick(true, 0)
        drift.tick(false, 2 * minute)
        assertFalse(drift.tick(true, 3 * minute))
        assertTrue(drift.tick(true, 6 * minute))
    }

    @Test
    fun whatIsLeftOutForAStretchIsNotADistraction() {
        assertTrue(distracting("com.instagram.android", null, "Instagram", emptyList()))
        assertFalse(distracting("com.instagram.android", null, "Instagram", listOf(Distraction("Instagram", 60, 1, false))))
        assertFalse(distracting("com.android.chrome", "docs.python.org", "Chrome", emptyList()))
        assertTrue(distracting("com.android.chrome", "youtube.com", "Chrome", emptyList()))
    }
}
