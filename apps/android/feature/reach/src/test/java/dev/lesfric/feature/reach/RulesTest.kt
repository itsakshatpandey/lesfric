package dev.lesfric.feature.reach

import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RulesTest {
    private val now = Instant.parse("2026-12-30T12:00:00Z")

    private fun job(title: String = "Backend Engineer", asks: List<Ask>? = null, stage: String = "new", verdict: String = "match") = JobHead(
        id = title, companyName = "Acme", origin = "feed", place = "india", title = title, location = "Bangalore",
        url = "https://x.test", applyUrl = "https://x.test", asks = asks, verdict = verdict, stage = stage,
        firstSeenAt = "2026-12-29T00:00:00Z", lastSeenAt = "2026-12-30T00:00:00Z", payBasis = "unknown",
    )

    private val mine = states(Skills(onResume = listOf("Python"), skillSet = listOf(Mark("Go", "know"), Mark("SQL", "learning"))))

    @Test
    fun anAskTakesTheBestOfItsSkills() {
        assertEquals(SkillState.Known, mine.of(Ask(listOf("Rust", "Go"), "must")))
        assertEquals(SkillState.Missing, mine.of(Ask(listOf("Rust"), "must")))
    }

    @Test
    fun theSkillLineNamesWhatIsMissing() {
        val asks = listOf(Ask(listOf("Python"), "must"), Ask(listOf("SQL"), "must"), Ask(listOf("Rust"), "plus"))
        assertEquals("Missing 1: SQL", skillLine(job(asks = asks), mine, true))
        assertEquals("No skills named in the posting", skillLine(job(), mine, true))
    }

    @Test
    fun filtersKeepWhatIsOpenAndMatches() {
        assertTrue(passes(job(), Filters(city = "Bengaluru", role = "Backend", q = "acme back"), mine))
        assertFalse(passes(job(stage = "applied"), Filters(), mine))
        assertFalse(passes(job(verdict = "out"), Filters(), mine))
        assertTrue(passes(job(verdict = "out"), Filters(out = true), mine))
    }

    @Test
    fun demandCountsEitherOfAPairOnlyWhenBothAreLacking() {
        val found = demand(listOf(job(asks = listOf(Ask(listOf("Rust", "C++"), "must")))), mine, now)
        assertEquals(1, found.skills.getValue("Rust").missing)
        assertEquals(1, found.skills.getValue("C++").onlyGap)
    }

    @Test
    fun timesReadAsOnTheWeb() {
        assertEquals("5 min ago", ago("2026-12-30T11:55:00Z", now))
        assertEquals("2 days ago", ago("2026-12-28T12:00:00Z", now))
        assertEquals("21", lakh(21.0))
    }
}
