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
    fun experienceIsReadFromTheReasons() {
        fun asking(reason: String, verdict: String = "match") = job(verdict = verdict).copy(reasons = listOf(reason))
        assertEquals(0, yearsAsked(asking("Open to freshers")))
        assertEquals(1, yearsAsked(asking("Asks for 1–3 years")))
        assertEquals(null, yearsAsked(asking("No experience stated")))
        assertTrue(passes(asking("Asks for 3+ years", "out"), Filters(exp = "3"), mine))
        assertFalse(passes(asking("Asks for 3+ years", "out"), Filters(exp = "2"), mine))
        assertFalse(passes(asking("For the 2025 batches", "out"), Filters(exp = "3"), mine))
        assertTrue(passes(asking("No experience stated"), Filters(exp = "none"), mine))
        assertTrue(passes(asking("Open to freshers"), Filters(exp = "0"), mine))
        assertFalse(passes(asking("Asks for 1–3 years"), Filters(exp = "0"), mine))
    }

    @Test
    fun thePackHoldsOnlyAnswersThatWereGiven() {
        val open = Job(
            id = "1", companyName = "Acme", origin = "feed", place = "india", title = "Engineer", location = "Pune",
            url = "https://x.test", applyUrl = "https://x.test", verdict = "match", stage = "new",
            firstSeenAt = "2026-12-29T00:00:00Z", lastSeenAt = "2026-12-30T00:00:00Z", payBasis = "unknown",
        )
        val profile = Profile(Contact(firstName = "Asha"), answers = listOf(SavedAnswer("a", "Notice period?", "None"), SavedAnswer("b", "Visa?", "")))
        val made = pack(open, profile, Pdf("cv.pdf", byteArrayOf(1, 2, 3))).toString()
        assertTrue("\"firstName\":\"Asha\"" in made)
        assertTrue("\"base64\":\"AQID\"" in made)
        assertTrue("Notice period?" in made)
        assertFalse("Visa?" in made)
    }

    @Test
    fun newerJobsComeFirstAndOldOnesCanBeLeftOut() {
        val old = job(title = "Old").copy(postedAt = "2026-08-01T00:00:00Z")
        val new = job(title = "New", verdict = "maybe").copy(postedAt = "2026-12-29T00:00:00Z")
        assertEquals(listOf("New", "Old"), listOf(old, new).sortedWith(byNewest(20.0)).map { it.title })
        assertFalse(passes(old, Filters(posted = "30"), mine, now))
        assertTrue(passes(new, Filters(posted = "7"), mine, now))
    }

    @Test
    fun topCompaniesLeadTheDayAndSeniorOnesStayOutOfForYou() {
        val plain = job(title = "Plain").copy(postedAt = "2026-12-29T08:00:00Z")
        val top = job(title = "Top", verdict = "maybe").copy(postedAt = "2026-12-29T02:00:00Z", top = true)
        assertEquals(listOf("Top", "Plain"), listOf(plain, top).sortedWith(byNewest(20.0)).map { it.title })
        val senior = job(verdict = "maybe").copy(reasons = listOf("Reads like a role for experienced people"))
        assertFalse(passes(senior, Filters(), mine, now))
        assertTrue(passes(senior, Filters(where = "All"), mine, now))
        assertEquals("Might be senior", verdictOf(senior).first)
        assertEquals(listOf("This week"), byAge(listOf(plain), now).map { it.first })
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
