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
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.SideMenuButton
import dev.lesfric.core.ui.Tabs
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import kotlinx.serialization.json.Json

/** What the screens need: the data, and adding a goal to Commit. */
internal class Reach(val repo: ReachRepository, val addGoal: suspend (String) -> Unit)

private val TABS = listOf("Jobs", "Applied", "Companies", "Skills", "Resume")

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
    DisposableEffect(Unit) {
        Tokens.calm = true
        onDispose { Tokens.calm = false }
    }
    val reach = remember(repo, addGoal) { Reach(repo, addGoal) }
    var tab by rememberSaveable { mutableStateOf("Jobs") }
    var jobId by rememberSaveable { mutableStateOf("") }
    val filters = rememberSaveable(saver = FILTERS) { mutableStateOf(Filters()) }
    // Kept up here, so that coming back from a job lands where it was opened.
    val findState = rememberLazyListState()
    var adding by rememberSaveable { mutableStateOf(false) }
    var settings by rememberSaveable { mutableStateOf(false) }

    BackHandler(enabled = jobId.isNotEmpty()) { jobId = "" }
    BackHandler(enabled = jobId.isEmpty() && tab != "Jobs") { tab = "Jobs" }

    val open = { id: String -> jobId = id }
    if (jobId.isNotEmpty()) {
        JobScreen(reach, jobId, onBack = { jobId = "" }, onSkill = {
            filters.value = Filters(skill = it)
            tab = "Jobs"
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
        }
        when (tab) {
            "Applied" -> TrackTab(reach, header, open)
            "Companies" -> CompaniesTab(reach, header)
            "Skills" -> SkillsTab(reach, header, onSkill = {
                filters.value = Filters(skill = it)
                tab = "Jobs"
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
