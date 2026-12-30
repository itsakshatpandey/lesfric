package dev.lesfric.app

import dev.lesfric.core.ui.LocalWeekGraphs
import dev.lesfric.core.ui.WeekGraphs
import dev.lesfric.feature.reflect.day.WeekFeelingGraph
import dev.lesfric.feature.reflect.day.WeekPeopleGraph
import dev.lesfric.feature.reflect.chronicle.ui.WeekTimeStats
import dev.lesfric.feature.reflect.capture.ui.WeekFeelingStats
import dev.lesfric.feature.reflect.connect.ui.WeekPeopleStats
import dev.lesfric.core.ui.LoadingBar
import dev.lesfric.core.ui.UnsavedTray
import androidx.compose.foundation.layout.statusBarsPadding
import dev.lesfric.feature.record.documentSlots
import dev.lesfric.core.ui.PullToReload
import dev.lesfric.core.ui.LocalDocumentSlots
import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.DrawerState
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.LifecycleResumeEffect
import dev.lesfric.core.ui.LocalPeopleSlots
import dev.lesfric.core.ui.LocalPhotoSlots
import dev.lesfric.core.ui.LocalSideMenu
import dev.lesfric.core.ui.LocalStatSlots
import dev.lesfric.feature.record.RecordScreens
import dev.lesfric.feature.reach.ReachScreens
import dev.lesfric.feature.collect.CollectScreen
import dev.lesfric.feature.collect.EntryCheck
import dev.lesfric.feature.collect.SavedEntry
import dev.lesfric.feature.reflect.album.photoSlots
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.bouncy
import dev.lesfric.core.ui.card
import dev.lesfric.feature.identity.data.User
import dev.lesfric.feature.reflect.chronicle.data.ChronicleRepository
import dev.lesfric.feature.reflect.capture.ui.CaptureScreen
import dev.lesfric.feature.reflect.capture.ui.Impressions
import dev.lesfric.feature.reflect.capture.ui.usualFeeling
import dev.lesfric.feature.reflect.connect.ui.ConnectScreen
import dev.lesfric.feature.reflect.connect.ui.peopleSlots
import dev.lesfric.feature.reflect.chronicle.ui.ChronicleScreen
import dev.lesfric.feature.reflect.chronicle.ui.EntryEditor
import dev.lesfric.feature.reflect.chronicle.ui.StartTaskTimer
import dev.lesfric.feature.reflect.chronicle.ui.TimerBar
import dev.lesfric.feature.reflect.commit.data.TimePoint
import dev.lesfric.feature.reflect.commit.data.TimeSlice
import dev.lesfric.feature.reflect.commit.data.TimeStatsSource
import dev.lesfric.feature.reflect.commit.ui.CategoryOption
import dev.lesfric.feature.reflect.commit.ui.CommitScreens
import dev.lesfric.feature.reflect.commit.ui.DayTimeline
import dev.lesfric.feature.reflect.commit.ui.TaskDetails
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import dev.lesfric.feature.reflect.commit.data.TimeNote
import dev.lesfric.feature.reflect.commit.data.NotedTask
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.merge
import dev.lesfric.core.ui.LocalCaptureSlots
import dev.lesfric.feature.reflect.capture.ui.captureSlots
import dev.lesfric.feature.reflect.day.GoalFeeling
import dev.lesfric.feature.reflect.day.ReflectScreens
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** Feeds the charts on Commit's goal page from Chronicle. */
private class ChronicleStats(private val repo: ChronicleRepository, private val zone: ZoneId) : TimeStatsSource {
    override val available = true
    override suspend fun series(goalId: String, range: String, offset: Int) =
        repo.goalStats(goalId, range, offset).series.map { TimePoint(it.label, it.minutes) }
    override suspend fun breakdown(goalId: String, range: String, offset: Int) =
        repo.goalStats(goalId, range, offset).breakdown.map { TimeSlice(it.name, it.minutes) }
    override suspend fun taskTotals() = repo.taskTotals().associate { it.taskId to it.minutes }
    override suspend fun notes(goalId: String) = repo.goalNotes(goalId).map { note ->
        val start = Instant.parse(note.start)
        TimeNote(
            start.atZone(zone).toLocalDate().toString(),
            note.end?.let { Duration.between(start, Instant.parse(it)).toMinutes().toInt() },
            note.title,
            note.description,
            note.tasks.map { NotedTask(it.id, it.name, it.goalName) },
        )
    }
}

/** The sections in the bar below, and the ones that look across them, in the side menu. */
private enum class Section(val title: String, val about: String? = null) {
    Reflect("Reflect"), Commit("Commit"), Chronicle("Chronicle"), Connect("Connect"), Capture("Capture"),
    Stats("Stats", "Patterns across everything"), Record("Record", "Your study notes"), Reach("Reach", "Jobs that suit you")
}

@Composable
fun SignedIn(container: AppContainer, user: User) {
    var section by rememberSaveable { mutableStateOf(Section.Chronicle) }
    val screens = rememberSaveableStateHolder()
    val chronicle = container.chronicle
    val stats = remember(chronicle, user.timezone) { ChronicleStats(chronicle, ZoneId.of(user.timezone)) }

    KeepTimerInSync(container)
    KeepReminders(container, user.timezone)
    BackHandler(enabled = section != Section.Chronicle) { section = Section.Chronicle }
    val menu = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val day = container.day
    // Anything written anywhere can change the day page and insights.
    LaunchedEffect(day) {
        merge(
            container.commit.revision.drop(1), chronicle.revision.drop(1),
            container.connect.revision.drop(1), container.capture.revision.drop(1),
        ).collect { day.invalidate() }
    }
    val captureForms = remember(container.capture, user.timezone) { captureSlots(container.capture, user.timezone) }
    val connect = container.connect
    val capture = container.capture
    val people = remember(connect, user.timezone) {
        peopleSlots(connect, user.timezone) { id, date, close -> EntryEditor(chronicle, user.timezone, id, date, close) }
    }

    val photos = remember(container.album) { photoSlots(container.album) }

    val documents = remember(container.record) { documentSlots(container.record) }

    val patterns = remember(container.stats, day) { statSlots(container.stats) { day.revision.collectAsState().value } }
    val weekGraphs = remember(day, user.timezone) {
        object : WeekGraphs {
            @Composable
            override fun Feelings(week: String) = WeekFeelingGraph(day, user.timezone, week)

            @Composable
            override fun People(week: String) = WeekPeopleGraph(day, week)
        }
    }
    val openPerson: (String) -> Unit = {
        connect.requestOpen(it)
        section = Section.Connect
    }

    CompositionLocalProvider(
        LocalPeopleSlots provides people, LocalCaptureSlots provides captureForms,
        LocalPhotoSlots provides photos, LocalDocumentSlots provides documents, LocalStatSlots provides patterns, LocalWeekGraphs provides weekGraphs,
        LocalSideMenu provides { scope.launch { menu.open() } },
    ) {
    SideMenu(menu, section, onSelect = {
        section = it
        scope.launch { menu.close() }
    }) {
    Column(Modifier.fillMaxSize()) {
        // The bar below takes care of the keyboard and navigation insets, so the screens must not add them again.
        Box(Modifier.weight(1f)) {
            PullToReload(
                onReload = {
                    container.commit.invalidate()
                    chronicle.invalidate()
                    connect.invalidate()
                    capture.invalidate()
                    day.invalidate()
                    container.record.invalidate()
                    container.reach.invalidate()
                    container.album.invalidate()
                },
                modifier = Modifier.fillMaxSize().consumeWindowInsets(WindowInsets.ime.union(WindowInsets.navigationBars)),
            ) {
                screens.SaveableStateProvider(section) {
                    when (section) {
                        Section.Reflect -> ReflectScreens(
                            day, user.timezone,
                            profile = { ProfileButton(container.auth, user) },
                            calendar = { date, today, version -> DayTimeline(container.commit, date, today, version) },
                            taskDetails = { id, today ->
                                TaskDetails(container.commit, id, today) { StartTaskTimer(chronicle, user.timezone, it.id, it.name) }
                            },
                            startTimer = { id, name -> StartTaskTimer(chronicle, user.timezone, id, name) },
                            notice = {
                                dev.lesfric.feature.record.ReviseNotice(container.record) {
                                    container.record.requestRevise()
                                    section = Section.Record
                                }
                            },
                            sections = mapOf(
                                "goals" to { week -> GoalStats(container.stats, user.timezone, day.revision.collectAsState().value, week) },
                                "time" to { week -> WeekTimeStats(chronicle, user.timezone, week) },
                                "feelings" to { week -> WeekFeelingStats(capture, user.timezone, week) },
                                "people" to { week -> WeekPeopleStats(connect, week, openPerson) },
                                "patterns" to { week -> WeekPatterns(container.stats, week, day.revision.collectAsState().value, openPerson) },
                            ),
                        )
                        Section.Commit -> CommitScreens(
                            container.commit, user.timezone,
                            timeStats = stats,
                            categories = { chronicle.categories().map { CategoryOption(it.id, it.name, it.archived) } },
                            taskAction = { StartTaskTimer(chronicle, user.timezone, it.id, it.name) },
                            stats = { GoalStats(container.stats, user.timezone, day.revision.collectAsState().value) },
                            goalExtra = {
                                GoalFeeling(day, user.timezone, it)
                                dev.lesfric.feature.record.GoalNotes(container.record, it) { note ->
                                    container.record.requestOpen(note)
                                    section = Section.Record
                                }
                            },
                        )
                        Section.Chronicle -> ChronicleScreen(chronicle, user.timezone) {
                            CollectScreen(
                                categories = { chronicle.categories().filter { !it.archived }.map { it.id to it.name } },
                                tasks = { chronicle.openTasks().map { it.id to "${it.name} · ${it.goalName}" } },
                            )
                        }
                        Section.Connect -> ConnectScreen(
                            connect, user.timezone,
                            entryEditor = { id, date, close -> EntryEditor(chronicle, user.timezone, id, date, close) },
                            impressions = { id, name -> Impressions(capture, user.timezone, id, name) },
                            usualFeeling = { id -> usualFeeling(capture, id) },
                        )
                        Section.Capture -> CaptureScreen(capture, user.timezone)
                        Section.Record -> RecordScreens(container.record)
                        Section.Reach -> ReachScreens(container.reach) { name ->
                            container.commit.createGoal(buildJsonObject { put("name", name) })
                        }
                        Section.Stats -> StatsScreen(onPerson = {
                            connect.requestOpen(it)
                            section = Section.Connect
                        })
                    }
                }
            }
        LoadingBar(Modifier.align(Alignment.TopCenter).statusBarsPadding())
        }
        // The timer bar rides above the keyboard, since it has a text field. The switch steps aside.
        Column(
            Modifier.fillMaxWidth().windowInsetsPadding(WindowInsets.ime.union(WindowInsets.navigationBars))
                .padding(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            UnsavedTray()
            TimerBar(chronicle, user.timezone)
            if (WindowInsets.ime.getBottom(LocalDensity.current) == 0) Switch(section) { section = it }
        }
    }
    }
    val saved = remember(chronicle) { chronicle.saved.map { SavedEntry(it.id, it.start) } }
    EntryCheck(saved, ZoneId.of(user.timezone))
    // After the screens, so that it is the first to hear Back while it is open.
    BackHandler(enabled = menu.isOpen) { scope.launch { menu.close() } }
    }
}

/** Slides in from the side its button is on, over whichever section is showing. */
@Composable
private fun SideMenu(state: DrawerState, selected: Section, onSelect: (Section) -> Unit, content: @Composable () -> Unit) {
    val direction = LocalLayoutDirection.current
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        ModalNavigationDrawer(
            drawerState = state,
            // Only to close it: the screens have sideways gestures of their own.
            gesturesEnabled = state.isOpen,
            drawerContent = {
                CompositionLocalProvider(LocalLayoutDirection provides direction) {
                    Column(
                        Modifier.width(272.dp).fillMaxHeight().background(Tokens.bg).safeDrawingPadding().padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text("lesfric", style = Type.title, modifier = Modifier.padding(start = 6.dp, bottom = 8.dp))
                        Section.entries.filter { it.about != null }.forEach { section ->
                            val on = section == selected
                            Column(
                                Modifier.fillMaxWidth().card(if (on) Tokens.signal else Tokens.surface).clickable { onSelect(section) }.padding(16.dp),
                            ) {
                                Text(section.title, style = Type.heading.copy(color = if (on) Tokens.onSignal else Tokens.text))
                                Text(section.about.orEmpty(), style = Type.bodySmall.copy(color = if (on) Tokens.onSignal.copy(alpha = 0.7f) else Tokens.text2))
                            }
                        }
                    }
                }
            },
        ) { CompositionLocalProvider(LocalLayoutDirection provides direction, content = content) }
    }
}

@Composable
private fun Switch(selected: Section, onSelect: (Section) -> Unit) {
    Row(Modifier.fillMaxWidth().card(Tokens.surface, Pill).padding(5.dp)) {
        Section.entries.filter { it.about == null }.forEach { section ->
            val on = section == selected
            val fill by animateColorAsState(if (on) Tokens.signal else Tokens.surface, tween(260), label = "section")
            val ink by animateColorAsState(if (on) Tokens.onSignal else Tokens.text2, tween(260), label = "sectionText")
            val source = remember { MutableInteractionSource() }
            Box(
                Modifier.weight(section.title.length + 3f).bouncy(source).heightIn(min = 46.dp).background(fill, Pill)
                    .clickable(source, indication = null) { onSelect(section) }
                    .semantics { contentDescription = "Open ${section.title}" },
                contentAlignment = Alignment.Center,
            ) {
                Text(section.title, style = Type.label.copy(color = ink, fontSize = 12.sp), maxLines = 1)
            }
        }
    }
}

/** Looks for reminders whenever plans, the calendar or the timer may have changed. */
@Composable
private fun KeepReminders(container: AppContainer, timezone: String) {
    val context = LocalContext.current
    var asked by rememberSaveable { mutableStateOf(false) }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {}
    val day by container.day.revision.collectAsState()
    val timer by container.chronicle.timer.collectAsState()
    LaunchedEffect(day, timer?.id) {
        ReminderCenter.zone(context, timezone)
        // A burst of writes makes one look.
        delay(1_500)
        val any = try {
            ReminderCenter.check(context)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            false
        }
        if (any && !asked && Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            asked = true
            permission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }
}

/**
 * Keeps the timer bar and the notification matching the server: it may have been
 * started or stopped on the web, or a linked task may have changed.
 */
@Composable
private fun KeepTimerInSync(container: AppContainer) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val repo = container.chronicle

    suspend fun refresh() {
        try {
            TimerNotification.sync(context, repo.refreshTimer())
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // Offline. Whatever is showing stays until the next try.
        }
    }

    // What it was last time, while the server is asked.
    LaunchedEffect(Unit) { repo.recallTimer() }
    LifecycleResumeEffect(Unit) {
        val job = scope.launch { refresh() }
        onPauseOrDispose {
            job.cancel()
            // Leaving the app is when the home screen comes back into view.
            Widgets.refresh(context)
        }
    }
    LaunchedEffect(Unit) {
        container.commit.revision.drop(1).collect { repo.invalidate() }
    }
    // Editing, deleting or trimming an entry may be a change to the running one.
    LaunchedEffect(Unit) {
        repo.revision.drop(1).collect { refresh() }
    }
    LaunchedEffect(Unit) {
        repo.timer.drop(1).collect {
            TimerNotification.sync(context, it)
            Widgets.refresh(context)
        }
    }

    val running by repo.timer.collectAsState()
    var asked by rememberSaveable { mutableStateOf(false) }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) TimerNotification.sync(context, repo.timer.value)
    }
    LaunchedEffect(running != null) {
        if (running != null && !asked && Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            asked = true
            permission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }
}
