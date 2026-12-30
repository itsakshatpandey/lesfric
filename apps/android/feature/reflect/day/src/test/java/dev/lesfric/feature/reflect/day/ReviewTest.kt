package dev.lesfric.feature.reflect.day

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.Instant
import java.time.ZoneId

class ReviewTest {
    private val utc = ZoneId.of("UTC")
    private fun at(text: String) = Instant.parse(text).toEpochMilli()
    private val task = TaskInfo("t", "Practise", "one_off", "started")

    @Test
    fun changesToATargetAreToldWithWhatWasDoneByThen() {
        val changes = listOf(
            TargetChange("d1", "added", null, 360, 0),
            TargetChange("d2", "changed", 360, 240, 60),
            TargetChange("d3", "removed", 240, null, 90),
        )
        val target = WeekTarget("goal", "g", "OS", 0, 360, dropped = true, trackedMinutes = 90, focusedMinutes = 90, changes = changes)
        assertEquals(listOf("d1: set to 6h", "d2: 6h → 4h, 1h done", "d3: dropped, 1h 30m done"), changeLines(target) { it })
    }

    @Test
    fun aTickedLineStaysTickedWhenTheLinesAreRewritten() {
        val before = listOf(TargetLine("Finish OS", done = true), TargetLine("Old", done = true))
        assertEquals(listOf(TargetLine("Finish OS", true), TargetLine("Mocks")), linesOf(" Finish OS \n\nMocks\n", before))
    }

    @Test
    fun aReminderStopsAfterItsLastDay() {
        val plan = IfThen("p", "Start", trigger = "time", minute = 9 * 60, days = (1..7).toList(), until = "2026-12-28")
        val list = remindersOf(listOf(plan), emptyList(), emptyList(), "2026-12-28", utc)
        assertEquals(listOf("plan:p:2026-12-28"), list.map { it.key })
    }

    @Test
    fun lastWeekIsAskedAboutOnMondayOnly() {
        assertEquals("review:2026-12-28", reviewReminder("2026-12-28", true, utc)?.key)
        assertNull(reviewReminder("2026-12-28", false, utc))
        assertNull(reviewReminder("2026-12-29", true, utc))
    }

    @Test
    fun aPlanAtATimeIsRemindedOnceOnItsDays() {
        // 2026-12-28 is a Monday.
        val plan = IfThen("p", "Start", trigger = "time", minute = 9 * 60, days = listOf(1))
        val list = remindersOf(listOf(plan), emptyList(), emptyList(), "2026-12-28", utc)
        assertEquals(listOf("plan:p:2026-12-28"), list.map { it.key })
        assertEquals(1, dueNow(list, emptySet(), at("2026-12-28T09:05:00Z")).size)
        assertEquals(0, dueNow(list, setOf("plan:p:2026-12-28"), at("2026-12-28T09:05:00Z")).size)
        assertEquals(0, dueNow(list, emptySet(), at("2026-12-28T10:00:00Z")).size)
        assertEquals(at("2026-12-28T09:00:00Z"), nextCheck(list, at("2026-12-28T08:50:00Z"), 1_800_000))
    }

    @Test
    fun aPlanCanFollowATimerAndATimedTaskNeedsNoReminder() {
        val follow = IfThen("p", "Stretch", trigger = "after", afterCategoryId = "c")
        val done = Entry(id = "e", start = "2026-12-28T08:00:00Z", end = "2026-12-28T09:00:00Z", categoryId = "c")
        val running = Entry(id = "r", start = "2026-12-28T09:00:00Z", task = EntryTask("t", "Practise"))
        val block = Scheduled("b", "2026-12-28", 600, 660, task, false)
        val list = remindersOf(listOf(follow), listOf(block), listOf(done, running), "2026-12-28", utc)
        assertEquals(listOf("after:p:e"), list.map { it.key })
    }
}
