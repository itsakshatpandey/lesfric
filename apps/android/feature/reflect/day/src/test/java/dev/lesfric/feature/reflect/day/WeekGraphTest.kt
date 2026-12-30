package dev.lesfric.feature.reflect.day

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class WeekGraphTest {
    private fun goal(id: String, parent: String? = null, byDay: List<Int> = List(7) { 0 }) =
        WeekChoice(id, id, parent, byDay = byDay)

    @Test
    fun aParentSitsOverTheMiddleOfItsChildrenAndTreesDoNotOverlap() {
        val forest = layoutForest(listOf(goal("a"), goal("b", "a"), goal("c", "a"), goal("d")))
        val at = forest.nodes.associateBy { it.goal.id }
        assertEquals((at.getValue("b").x + at.getValue("c").x) / 2, at.getValue("a").x, 0.01f)
        assertTrue(at.getValue("d").x - at.getValue("c").x >= NODE_W)
        assertEquals(listOf("a", "c"), at.getValue("c").path)
    }

    @Test
    fun picksInOneTreeChargeTheWayUpToWhatTheyShare() {
        val forest = layoutForest(listOf(goal("a"), goal("b", "a"), goal("c", "a")))
        assertEquals(setOf("b", "c"), chargedLinks(forest.nodes, setOf("b", "c")))
        assertEquals(emptySet<String>(), chargedLinks(forest.nodes, setOf("b")))
    }

    @Test
    fun aWeekAsOfADayCountsOnlyUpToIt() {
        val week = WeekReview(
            "2026-12-28", 3, emptyList(), WeekTotal(600, 300, 300), listOf(goal("a", byDay = listOf(60, 30, 0, 0, 0, 0, 0))),
            emptyList(), listOf(WeekPerson("p", "P", seen = true, days = listOf(2))), 0, previous = emptyList(),
            days = listOf(DayTotal(60, 5), DayTotal(30, 0)), offers = emptyList(), last = LastWeek("2026-12-21", false),
        )
        val monday = asOf(week, 1)
        assertEquals(60, monday.goals.single().focusedMinutes)
        assertEquals(60, monday.total.countedMinutes)
        assertEquals(5, monday.total.unplannedMinutes)
        assertEquals(false, monday.people.single().seen)
        assertEquals(listOf("a" to 30), dayStory(week, 2).goals)
        assertEquals(listOf("P"), dayStory(week, 2).people)
    }
}
