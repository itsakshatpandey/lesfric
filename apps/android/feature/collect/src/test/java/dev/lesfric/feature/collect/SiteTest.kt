package dev.lesfric.feature.collect

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SiteTest {
    @Test
    fun keepsOnlyTheSite() {
        assertEquals("m.youtube.com", siteOf("https://m.youtube.com/watch?v=abc"))
        assertEquals("example.com", siteOf("www.Example.com/manga/chapter-12#p3"))
        assertEquals("example.com", siteOf("example.com:8080?q=1"))
        assertEquals("example.com", siteOf("https://me:secret@example.com/x"))
    }

    @Test
    fun ignoresSearchesAndInternalPages() {
        listOf(null, "", "Search or type URL", "manga", "chrome://settings", "edge://newtab", "file:///a.b")
            .forEach { assertNull(it, siteOf(it)) }
    }
}
