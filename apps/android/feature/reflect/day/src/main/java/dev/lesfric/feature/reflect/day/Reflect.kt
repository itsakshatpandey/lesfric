package dev.lesfric.feature.reflect.day

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Place
import dev.lesfric.core.ui.SceneTitle
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import kotlinx.serialization.Serializable
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

@Serializable internal data object DayRoute
@Serializable internal data object InsightsRoute
@Serializable internal data class WeekRoute(val date: String)
@Serializable internal data object PlanRoute

/** Reflect: the day page, with the week write-up and insights behind it. */
@Composable
fun ReflectScreens(
    repo: DayRepository,
    timezone: String,
    profile: @Composable () -> Unit,
    /** One day of the Commit calendar. The last argument changes whenever the day's plans do. */
    calendar: @Composable (date: String, today: String, version: Any?) -> Unit,
    /** Commit's description, status and actions for one task, shown under its name. */
    taskDetails: @Composable (taskId: String, today: String) -> Unit,
    /** A button that starts a timer on a task. */
    startTimer: @Composable (taskId: String, name: String) -> Unit,
    /** Something waiting elsewhere in the app, shown on today. */
    notice: @Composable () -> Unit = {},
    /** Each part of the app's statistics for one week, given its Monday. */
    sections: Map<String, @Composable (week: String) -> Unit> = emptyMap(),
) {
    val nav = rememberNavController()
    NavHost(nav, startDestination = DayRoute) {
        composable<DayRoute> {
            DayScreen(
                repo, timezone, Dates.today(timezone), onDate = {},
                onWeek = { nav.navigate(WeekRoute(it)) },
                onInsights = { nav.navigate(InsightsRoute) },
                onPlan = { nav.navigate(PlanRoute) },
                profile = profile,
                calendar = calendar,
                taskDetails = taskDetails,
                notice = notice,
            )
        }
        composable<InsightsRoute> { InsightsScreen(repo, timezone) { nav.popBackStack() } }
        composable<WeekRoute> {
            WeekScreen(
                repo, timezone, it.toRoute<WeekRoute>().date, sections,
                onFinished = {
                    nav.popBackStack()
                    nav.navigate(PlanRoute)
                },
            ) { nav.popBackStack() }
        }
        composable<PlanRoute> {
            PlanScreen(repo, timezone, { task -> startTimer(task.id, task.name) }) { nav.popBackStack() }
        }
    }
}

/** How days spent on a top-level goal have felt. Nothing until there's enough to say. */
@Composable
fun GoalFeeling(repo: DayRepository, timezone: String, goalId: String) {
    val year = load(repo, "year") { repo.year(timezone) }.data ?: return
    val feel = remember(year, goalId) { howGoalsFeel(year.days, year.names).firstOrNull { it.id == goalId } } ?: return
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("How this goal feels", style = Type.heading)
        Text(signed(feel.average), style = Type.title)
        Text(
            "On the ${feel.days} days you gave it time and logged a feeling, on a scale of −4 to +4. Your days overall average ${signed(feel.overall)}.",
            style = Type.bodySmall,
        )
    }
}

@Composable
private fun Page(onBack: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState())
            .padding(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 40.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        LButton("←  Back", onBack, variant = Variant.Ghost)
        content()
    }
}

@Composable
private fun Panel(title: String, about: String, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(title, style = Type.heading)
        Text(about, style = Type.bodySmall)
        content()
    }
}

@Composable
private fun Empty(text: String) = Text(text, style = Type.bodySmall.copy(color = Tokens.text3))

@Composable
private fun Fact(title: String, detail: String, value: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(title, style = Type.body)
            Text(detail, style = Type.label)
        }
        Text(value, style = Type.mono.copy(color = Tokens.text))
    }
}

@Composable
private fun Bars(buckets: List<Bucket>) {
    Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
        buckets.forEach { b ->
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(b.label, style = Type.label, modifier = Modifier.width(96.dp))
                Box(Modifier.weight(1f).height(8.dp).background(Tokens.raised, Pill)) {
                    b.average?.let {
                        if (abs(it) > 0.01) Box(Modifier.fillMaxWidth((abs(it) / 4).toFloat().coerceAtMost(1f)).height(8.dp).background(if (it < 0) Tokens.bad else Tokens.good, Pill))
                    }
                }
                Text(b.average?.let(::signed) ?: "–", style = Type.mono, modifier = Modifier.width(38.dp))
                Text("${b.count}", style = Type.label, modifier = Modifier.width(22.dp))
            }
        }
    }
}

private fun onDays(f: Factor) = if (f.kind == "person") "On days you saw ${f.name}" else "On days with time on ${f.name}"
private fun theDayBefore(f: Factor) = if (f.kind == "person") "You had seen ${f.name}" else "You had spent time on ${f.name}"

@Composable
internal fun InsightsScreen(repo: DayRepository, timezone: String, onBack: () -> Unit) {
    val zone = remember(timezone) { ZoneId.of(timezone) }
    val today = Dates.today(timezone)
    val loaded = load(repo, "insights") { repo.sinceDecember(timezone) to repo.calendar(maxOf(Dates.addDays(today, -90), INSIGHTS_SINCE), today) }
    Page(onBack) {
        SceneTitle(Place.Stars, "Insights", "What your days add up to")
        ErrorNote(loaded.error)
        val (year, calendar) = loaded.data ?: run {
            if (loaded.error == null) Text("Working it out…", style = Type.bodySmall)
            return@Page
        }
        Text("Computed from what you’ve recorded since December 2026, with feelings from the 10th. These are things that happened together, which isn’t the same as one causing the other.", style = Type.bodySmall)
        val records = year.records
        val moodDays = year.days.values.count { it.mood != null }
        val needMood = "Shows up once you have logged feelings on $MIN_DAYS different days. You have $moodDays."

        FocusCard(records.entries, records.categories, Dates.addDays(today, -29), today, zone)

        Panel("What lifts you, what drains you", "Average feeling on days with something, against days without it.") {
            val lifts = liftsAndDrains(year.days, year.names)
            when {
                moodDays < MIN_DAYS -> Empty(needMood)
                lifts.isEmpty() -> Empty("Nothing has $MIN_SIDE days with it and $MIN_SIDE without yet.")
                else -> lifts.take(8).forEach {
                    Fact(onDays(it.factor), "${signed(it.with)} over ${it.withDays} days · otherwise ${signed(it.without)} over ${it.withoutDays}", signed(it.with - it.without))
                }
            }
        }
        Panel("Mood by time and weekday", "Feelings from −4 (bad) to +4 (good). The small number is how many.") {
            val rhythm = moodRhythm(records.feelings, records.types, zone)
            if (rhythm.days < MIN_DAYS) Empty(needMood)
            else {
                Bars(rhythm.hours)
                Box(Modifier.fillMaxWidth().height(1.dp).background(Tokens.line))
                Bars(rhythm.weekdays)
            }
        }
        Panel("Before a bad day", "What was noticeably more or less common the day before your low days.") {
            val before = beforeBadDays(year.days, year.names)
            when {
                moodDays < MIN_DAYS -> Empty(needMood)
                before.isEmpty() -> Empty("No clear difference yet. This needs at least $MIN_SIDE low days and $MIN_SIDE others.")
                else -> before.take(6).forEach {
                    Fact(theDayBefore(it.factor), "before ${(it.beforeBad * 100).roundToInt()}% of ${it.badDays} low days · before ${(it.beforeOther * 100).roundToInt()}% of ${it.otherDays} other days", if (it.beforeBad > it.beforeOther) "more" else "less")
                }
            }
        }
        Panel("What you say, what you do", "Your goals in priority order, with their share of your goal time in the last 30 days, and of all tracked time.") {
            val goals = sayVsDo(year.days, records.goals, Dates.addDays(today, -29))
            if (goals.isEmpty()) Empty("No goals in play.")
            goals.forEach {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row {
                        Text("${it.rank}. ${it.name}", style = Type.body, modifier = Modifier.weight(1f))
                        Text("${(it.share * 100).roundToInt()}% · ${hoursText(it.minutes)} · ${(it.ofAll * 100).roundToInt()}% of all", style = Type.mono)
                    }
                    Box(Modifier.fillMaxWidth().height(8.dp).background(Tokens.raised, Pill)) {
                        if (it.share > 0) Box(Modifier.fillMaxWidth(it.share.toFloat()).height(8.dp).background(Tokens.signal, Pill))
                    }
                }
            }
        }
        Panel("Intended and actual", "Of the tasks you picked for a day, how many were done that day. Last 90 days, from December 2026.") {
            val follow = intendedVsActual(calendar.scheduled, records.tasks, today, zone)
            if (follow.planned == 0) Empty("Pick tasks for your days and this fills in once those days have passed.")
            else {
                Text("${(follow.done * 100.0 / follow.planned).roundToInt()}%", style = Type.title)
                Text("${follow.done} of ${follow.planned} done on the day", style = Type.bodySmall)
                follow.byLoad.filter { it.days > 0 }.forEach {
                    Fact("Days with ${it.label}", "${it.done} of ${it.planned} done, over ${it.days} ${if (it.days == 1) "day" else "days"}", "${(it.done * 100.0 / it.planned).roundToInt()}%")
                }
            }
        }
        Panel("Tasks you might be avoiding", "Picked for three or more days, still open, with under 30 minutes on them.") {
            val avoided = avoidedTasks(calendar.scheduled, records.tasks, records.entries, today, System.currentTimeMillis())
            if (avoided.isEmpty()) Empty("Nothing fits that right now.")
            avoided.forEach {
                Fact(it.name, "picked on ${it.days} days", hoursText(it.minutes))
                AvoidedActions(repo, it, today)
            }
        }
        Panel("Your time estimates", "Time tracked against the time a task was given on the calendar. Last 90 days, from December 2026.") {
            val estimate = estimateRatio(calendar.scheduled, records.entries, { localDate(it, zone) }, today)
            if (estimate == null) Empty("Shows up after 5 tasks that had a time on the calendar and were tracked.")
            else Text(estimateText(estimate), style = Type.body)
        }
        Panel("How your goals feel", "Average feeling on days you gave time to each goal.") {
            val feel = howGoalsFeel(year.days, year.names)
            if (feel.isEmpty()) Empty("Needs $MIN_SIDE days where you both worked on a goal and logged a feeling.")
            feel.forEach { Fact(it.name, "${it.days} days · your days overall average ${signed(it.overall)}", signed(it.average)) }
        }
        Panel("Chapters", "Month by month, with what changed sharply.") {
            val months = chapters(year.days, year.names)
            if (months.isEmpty()) Empty("Nothing recorded yet.")
            months.forEach { m ->
                val detail = (listOfNotNull("${m.hours}h tracked", if (m.socialHours > 0) "${m.socialHours}h with people" else null, m.top?.let { "mostly $it" }) + m.shifts).joinToString(" · ")
                Fact(YearMonth.parse(m.month).format(DateTimeFormatter.ofPattern("MMMM yyyy", Locale.US)), detail, m.mood?.let(::signed) ?: "–")
            }
        }
    }
}

private fun list(names: List<String>): String =
    if (names.size <= 1) names.firstOrNull().orEmpty() else "${names.dropLast(1).joinToString(", ")} and ${names.last()}"

/** A week, written up from what was recorded in it. */
@Composable
internal fun WeekScreen(
    repo: DayRepository,
    timezone: String,
    initial: String,
    sections: Map<String, @Composable (week: String) -> Unit>,
    onFinished: () -> Unit,
    onBack: () -> Unit,
) {
    val zone = remember(timezone) { ZoneId.of(timezone) }
    val today = Dates.today(timezone)
    var date by androidx.compose.runtime.saveable.rememberSaveable { androidx.compose.runtime.mutableStateOf(initial) }
    val monday = mondayOf(date)
    val sunday = Dates.addDays(monday, 6)
    val loaded = load(repo, monday) {
        Triple(monday, Year.of(repo.records(monday, sunday), timezone), repo.calendar(monday, sunday))
    }
    Page(onBack) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(Modifier.weight(1f).padding(start = 6.dp)) {
                Text("${Dates.short(monday, today)} – ${Dates.short(sunday, today)}", style = Type.label)
                Text("Your week", style = Type.title)
            }
            IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowLeft, "Previous week", { date = Dates.addDays(monday, -7) })
            if (sunday < today) IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowRight, "Next week", { date = Dates.addDays(monday, 7) })
        }
        var tab by androidx.compose.runtime.saveable.rememberSaveable { androidx.compose.runtime.mutableStateOf("review") }
        dev.lesfric.core.ui.Tabs(listOf("review") + sections.keys, tab, { tab = it })
        sections[tab]?.let { section ->
            androidx.compose.runtime.key(tab, monday) { section(monday) }
            return@Page
        }
        ErrorNote(loaded.error)
        val (_, week, calendar) = loaded.data?.takeIf { it.first == monday } ?: return@Page
        fun inWeek(d: String) = d in monday..sunday
        val days = week.days.values.filter { inWeek(it.date) }
        val minutes = (days.sumOf { it.ms } / 60_000.0).roundToInt()
        val goals = mutableMapOf<String, Long>()
        val people = mutableSetOf<String>()
        for (d in days) {
            for ((id, ms) in d.goals) goals[id] = (goals[id] ?: 0) + ms
            people += d.people
        }
        val top = goals.entries.sortedByDescending { it.value }.take(3)
            .mapNotNull { (id, ms) -> week.names.goals[id]?.let { "$it (${hoursText((ms / 60_000.0).roundToInt())})" } }
        val r = week.records
        val oneOffs = r.tasks.filter { t -> t.completedAt?.let { inWeek(localDate(it, zone)) } == true }
        val completed = oneOffs.size + calendar.recurring.count { it.done }
        val moods = days.mapNotNull { it.mood }
        val thoughts = load(repo, "thoughts-$monday") { repo.thoughts(monday, sunday) }.data.orEmpty()
            .filter { inWeek(localDate(it.at, zone)) }
        val types = r.types.associateBy { it.id }
        val felt = r.feelings.filter { inWeek(localDate(it.at, zone)) }
        val about = felt.flatMap { f -> f.personIds.mapNotNull { id -> types[f.feelingTypeId]?.let { id to it.name } } }
            .groupBy({ it.first }, { it.second })
        WeeklyReview(
            repo, timezone, monday, about,
            focus = { FocusCard(r.entries, r.categories, monday, sunday, zone) },
            letter = {
                Column(Modifier.fillMaxWidth().card().padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Text(
                        (if (minutes == 0) "You didn’t track any time this week." else "You tracked ${hoursText(minutes)} this week.") +
                            (if (top.isNotEmpty()) " Most of your goal time went to ${list(top)}." else ""),
                        style = Type.body,
                    )
                    Text(
                        (if (completed == 0) "No tasks were completed." else "You completed $completed ${if (completed == 1) "task" else "tasks"}, counting every time a repeating one was done.") +
                            (if (oneOffs.isNotEmpty()) " Finished: ${list(oneOffs.map { it.name })}." else ""),
                        style = Type.body,
                    )
                    if (r.progress.isNotEmpty()) {
                        Text("What moved forward", style = Type.heading)
                        r.progress.sortedBy { it.date }.forEach { Text("·  ${it.text}", style = Type.body) }
                    }
                    if (r.events.isNotEmpty()) {
                        Text("What happened", style = Type.heading)
                        r.events.sortedBy { it.at }.forEach { Text("${Dates.short(localDate(it.at, zone), today)}  ·  ${it.description}", style = Type.body) }
                    }
                    val seen = people.mapNotNull(week.names.people::get)
                    if (seen.isNotEmpty()) Text("You spent some of it with ${list(seen)}.", style = Type.body)
                    Text(
                        if (moods.isEmpty()) "You didn’t log how you felt."
                        else "You logged feelings on ${moods.size} ${if (moods.size == 1) "day" else "days"}, averaging ${signed(moods.average())} on a scale of −4 to +4.",
                        style = Type.body,
                    )
                }
            },
            feelings = {
                FeelingGraph(felt, types, week.names.people) { at ->
                    java.time.temporal.ChronoUnit.DAYS.between(java.time.LocalDate.parse(monday), java.time.LocalDate.parse(localDate(at, zone))).toInt()
                }
                if (thoughts.isNotEmpty()) Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Thoughts", style = Type.heading)
                    thoughts.sortedBy { it.at }.forEach { Text("${Dates.short(localDate(it.at, zone), today)}  ·  ${it.text}", style = Type.body) }
                }
            },
            onFinished = onFinished,
        )
    }
}

/** This week's targets, behind the banner on today's page. */
@Composable
internal fun PlanScreen(repo: DayRepository, timezone: String, startTimer: @Composable (TaskRef) -> Unit, onBack: () -> Unit) {
    Page(onBack) {
        Text("This week", style = Type.title, modifier = Modifier.padding(start = 6.dp))
        PlanContent(repo, timezone, startTimer, onDone = onBack)
    }
}
