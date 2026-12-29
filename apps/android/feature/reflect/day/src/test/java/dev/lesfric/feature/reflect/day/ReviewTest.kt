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

    private fun goal(id: String, parent: String?, hours: Double?, short: Int = 0) =
        GoalPace(id, id, parent, "active", 60, 120, 90, hours?.let { Aim(hours = it) }, short)

    @Test
    fun aimsUnderAnAimedGoalAreNotCountedTwice() {
        assertEquals(360, aimedMinutes(listOf(goal("a", null, 6.0), goal("b", "a", 2.0), goal("c", null, null))))
    }

    @Test
    fun goalsThatOnlyPassTimeDownAreSkipped() {
        fun g(id: String, parent: String?, minutes: Int, aim: Aim? = null) = GoalPace(id, id, parent, "active", minutes, aim = aim)
        fun show(nodes: List<PaceNode>): String = nodes.joinToString(",") { n ->
            n.goal.goalId + if (n.children.isEmpty()) "" else "(" + show(n.children) + ")"
        }
        val chain = listOf(g("A", null, 600), g("B", "A", 600), g("C", "B", 600), g("D", "C", 600))
        assertEquals("A(D)", show(paceTree(chain)))
        assertEquals("A(C(D))", show(paceTree(chain.map { if (it.goalId == "C") g("C", "B", 600, Aim(hours = 1.0)) else it })))
        assertEquals("A(B(C,D))", show(paceTree(listOf(g("A", null, 600), g("B", "A", 600), g("C", "B", 300), g("D", "B", 300)))))
    }

    @Test
    fun twoShortWeeksAreOfferedASmallerAim() {
        assertEquals(emptyList<Suggestion>(), suggestions(listOf(goal("a", null, 6.0, 1))))
        assertEquals(2.0, suggestions(listOf(goal("a", null, 6.0, 2))).single().lowerTo!!, 0.0)
        assertNull(suggestions(listOf(goal("a", null, 1.0, 2))).single().lowerTo)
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
