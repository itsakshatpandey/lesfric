package dev.lesfric.feature.collect

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class IncognitoTest {
    @Test
    fun onlyChromeInsideAStretchIsHidden() {
        val periods = listOf(10L..20L, 30L..Long.MAX_VALUE)
        assertTrue(hidden(Incognito.CHROME, 15, periods))
        assertTrue(hidden(Incognito.CHROME, 99, periods))
        assertFalse(hidden(Incognito.CHROME, 25, periods))
        assertFalse(hidden("com.whatsapp", 15, periods))
    }
}
