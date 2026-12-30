package dev.lesfric.feature.reach

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.SideMenuButton
import dev.lesfric.core.ui.Tabs
import dev.lesfric.core.ui.Type
import kotlinx.serialization.json.Json

/** What the screens need: the data, and adding a goal to Commit. */
internal class Reach(val repo: ReachRepository, val addGoal: suspend (String) -> Unit)

private val TABS = listOf("Find", "Applied", "Companies", "Skills", "Resume")

private val FILTERS = listSaver<androidx.compose.runtime.MutableState<Filters>, String>(
    save = { listOf(Json.encodeToString(Filters.serializer(), it.value)) },
    restore = { mutableStateOf(Json.decodeFromString(Filters.serializer(), it.first())) },
)

/** A scrolling screen whose first items are the header shared by the tabs. */
@Composable
internal fun Page(header: @Composable () -> Unit, state: LazyListState = rememberLazyListState(), content: LazyListScope.() -> Unit) {
    LazyColumn(
        Modifier.fillMaxSize().statusBarsPadding(),
        state = state,
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 18.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item(key = "header") { Column(verticalArrangement = Arrangement.spacedBy(10.dp)) { header() } }
        content()
    }
}

/** Jobs that suit, what has been applied to, and the resume they are made from. */
@Composable
fun ReachScreens(repo: ReachRepository, addGoal: suspend (String) -> Unit) {
    val reach = remember(repo, addGoal) { Reach(repo, addGoal) }
    var tab by rememberSaveable { mutableStateOf("Find") }
    var jobId by rememberSaveable { mutableStateOf("") }
    val filters = rememberSaveable(saver = FILTERS) { mutableStateOf(Filters()) }
    // Kept up here, so that coming back from a job lands where it was opened.
    val findState = rememberLazyListState()
    var adding by rememberSaveable { mutableStateOf(false) }
    var settings by rememberSaveable { mutableStateOf(false) }

    BackHandler(enabled = jobId.isNotEmpty()) { jobId = "" }
    BackHandler(enabled = jobId.isEmpty() && tab != "Find") { tab = "Find" }

    val open = { id: String -> jobId = id }
    if (jobId.isNotEmpty()) {
        JobScreen(reach, jobId, onBack = { jobId = "" }, onSkill = {
            filters.value = Filters(skill = it)
            tab = "Find"
            jobId = ""
        })
    } else {
        val header: @Composable () -> Unit = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Reach", style = Type.title, modifier = Modifier.weight(1f))
                IconTap(Icons.Rounded.Add, "Add a job", { adding = true })
                IconTap(Icons.Rounded.Settings, "Reach settings", { settings = true })
                SideMenuButton()
            }
            Tabs(TABS, tab, { tab = it })
            StatusLine(reach, onResume = { tab = "Resume" }, onFailing = { tab = "Companies" })
        }
        when (tab) {
            "Applied" -> TrackTab(reach, header, open)
            "Companies" -> CompaniesTab(reach, header)
            "Skills" -> SkillsTab(reach, header, onSkill = {
                filters.value = Filters(skill = it)
                tab = "Find"
            })
            "Resume" -> ProfileTab(reach, header)
            else -> FindTab(reach, header, findState, filters.value, { filters.value = it }, open)
        }
    }
    if (adding) AddJobSheet(reach, onDismiss = { adding = false }, onAdded = {
        adding = false
        jobId = it
    })
    if (settings) SettingsSheet(reach) { settings = false }
}

@Composable
private fun StatusLine(reach: Reach, onResume: () -> Unit, onFailing: () -> Unit) {
    val revision by reach.repo.revision.collectAsState()
    val loaded = load(Unit, revision) { reach.repo.state() }
    val check = rememberAction()
    val data = loaded.data
    ErrorNote(loaded.error ?: check.error)
    if (data == null) return
    val checking = data.checking || check.busy
    val words = buildList {
        add(if (checking) "Checking now. This can take 3 minutes." else data.lastCheckAt?.let { "Checked ${ago(it)}" } ?: "Not checked yet")
        data.lastSummary?.let { add(plural(it.added, "new job")) }
        data.firstLook?.let { add("First look: ${it.read} of ${it.total} companies read") }
        addAll(data.notes)
        if (!data.ai.enabled) add("AI is off")
        if (data.ai.pausedUntil != null) add("AI paused for a while, Claude asked to slow down")
    }
    Panel {
        Quiet(words.joinToString(" · "))
        data.ai.error?.let { Warn(it) }
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            TextLink(if (checking) "Checking…" else "Check now", { if (!checking) check.run { reach.repo.check() } })
            if (data.failing > 0) TextLink("${plural(data.failing, "company", "companies")} failing", onFailing)
            if (!data.profileReady) TextLink("Add your resume", onResume)
        }
    }
}
