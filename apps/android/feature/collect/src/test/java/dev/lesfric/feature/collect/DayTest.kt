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
    fun lengthsRead() {
        assertEquals("9m", length(540))
        assertEquals("1h 05m", length(3900))
    }
}
