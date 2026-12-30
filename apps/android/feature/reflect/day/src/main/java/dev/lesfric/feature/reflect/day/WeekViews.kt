package dev.lesfric.feature.reflect.day

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.ErrorNote
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit

/** A week's feelings drawn day by day. */
@Composable
fun WeekFeelingGraph(repo: DayRepository, timezone: String, week: String) {
    val zone = remember(timezone) { ZoneId.of(timezone) }
    val sunday = Dates.addDays(week, 6)
    val loaded = load(repo, "week-feelings-$week") { Year.of(repo.records(week, sunday), timezone) }
    ErrorNote(loaded.error)
    val data = loaded.data ?: return
    val felt = data.records.feelings.filter { localDate(it.at, zone) in week..sunday }
    FeelingGraph(felt, data.records.types.associateBy { it.id }, data.names.people) { at ->
        ChronoUnit.DAYS.between(LocalDate.parse(week), LocalDate.parse(localDate(at, zone))).toInt()
    }
}

/** You in the middle, and whoever you saw or picked that week around you. */
@Composable
fun WeekPeopleGraph(repo: DayRepository, week: String) {
    val loaded = load(repo, "review-$week") { repo.week(week) }
    ErrorNote(loaded.error)
    val data = loaded.data?.takeIf { it.week == week } ?: return
    val picked = picksOf(data).map { it.id }.toSet()
    val people = data.people.filter { it.seen || it.id in picked }.sortedByDescending { it.minutes }.take(14)
    if (people.isEmpty()) return
    WeekGraph(data, emptyList(), people, null, height = 320, past = true, onGoal = {}, onPerson = {})
}
