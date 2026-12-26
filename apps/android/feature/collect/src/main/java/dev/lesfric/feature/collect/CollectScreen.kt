package dev.lesfric.feature.collect

import android.Manifest
import android.accessibilityservice.AccessibilityServiceInfo
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.clickable
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.LifecycleResumeEffect
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.LocalPeopleSlots
import dev.lesfric.core.ui.Segmented
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDate

private const val TODAY = "today"
private const val DISTRACTIONS = "distractions"
private const val REVIEW = "review"
private const val SETUP = "setup"

/** Automatic time tracking: the live timer, distractions, drafts to approve, and permissions. */
@Composable
fun CollectScreen(categories: suspend () -> List<Pair<String, String>>) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var tab by rememberSaveable { mutableStateOf(TODAY) }
    var day by remember { mutableStateOf<Day?>(null) }
    var reload by remember { mutableIntStateOf(0) }
    var choices by remember { mutableStateOf<List<Pair<String, String>>>(emptyList()) }

    LifecycleResumeEffect(reload) {
        CatchUpJob.schedule(context)
        TrackerService.start(context)
        val job = scope.launch {
            if (choices.isEmpty()) choices = runCatching { categories() }.getOrDefault(emptyList())
            while (true) {
                day = withContext(Dispatchers.IO) {
                    runCatching { UsageReader.sync(context) }
                    // Sent first, so that the answer includes the last minute.
                    Collect.upload(context)
                    Collect.day() ?: localDay(LogStore.readDay(context, LocalDate.now()), System.currentTimeMillis())
                }
                delay(30_000)
            }
        }
        onPauseOrDispose { job.cancel() }
    }

    /** Runs a change off the main thread, says what went wrong, and reads the day again. */
    fun act(change: () -> Unit) {
        scope.launch {
            val failure = withContext(Dispatchers.IO) { runCatching(change).exceptionOrNull() }
            if (failure != null) Toast.makeText(context, failure.displayMessage(), Toast.LENGTH_LONG).show()
            reload++
        }
    }

    Column(
        Modifier.fillMaxSize().statusBarsPadding().verticalScroll(rememberScrollState()).padding(start = 18.dp, end = 18.dp, top = 18.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Collect", style = Type.title)
        Segmented(listOf(TODAY, DISTRACTIONS, REVIEW, SETUP), tab, { tab = it })
        val now = day
        if (tab == SETUP) {
            SetupTab()
            return@Column
        }
        if (!UsageReader.allowed(context)) {
            Column(Modifier.fillMaxWidth().card().padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Turn on tracking", style = Type.heading)
                Text("Collect needs usage access to see which app is in front.", style = Type.bodySmall)
                LButton("Open setup", { tab = SETUP }, Modifier.fillMaxWidth(), variant = Variant.Primary)
            }
        }
        if (now == null) {
            Text("Loading…", style = Type.bodySmall)
            return@Column
        }
        if (!now.allDevices) Text("This device only, until the server answers. ${Collect.status(context)}", style = Type.bodySmall)
        when (tab) {
            TODAY -> {
                LiveCard(now.live)
                Stats(now)
                DistractionsCard(now, Modifier.clickable { tab = DISTRACTIONS })
                if (now.drafts.isNotEmpty()) {
                    LButton("Review ${now.drafts.size} drafts", { tab = REVIEW }, Modifier.fillMaxWidth(), variant = Variant.Primary)
                }
            }
            DISTRACTIONS -> DistractionsTab(now, apply = { ids -> act { Collect.applyFocus(ids) } })
            REVIEW -> {
                if (now.drafts.isEmpty()) Text("Nothing to review today.", style = Type.bodySmall)
                now.drafts.forEach { draft -> key(draft.start, draft.end) { DraftCard(draft, choices, ::act) } }
                LButton("Mapping, timer settings and earlier days", {
                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(Collect.webPage)))
                }, Modifier.fillMaxWidth(), variant = Variant.Ghost)
            }
        }
    }
}

@Composable
private fun DistractionsTab(day: Day, apply: (List<String>?) -> Unit) {
    DistractionsCard(day)
    if (day.affected.isNotEmpty()) {
        Text("What it cost your time entries", style = Type.heading)
        val stale = day.affected.count { it.focus != it.next }
        if (stale > 1) LButton("Update all $stale", { apply(null) }, Modifier.fillMaxWidth(), variant = Variant.Primary)
    }
    day.affected.forEach { entry ->
        Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Column(Modifier.weight(1f)) {
                    Text(entry.label, style = Type.name)
                    Label("${clock(entry.start)} – ${clock(entry.end)}")
                }
                val was = entry.focus?.takeIf { it != entry.next }?.let { "$it% → " }.orEmpty()
                Text("$was${entry.next}%", style = Type.heading.copy(fontSize = 18.sp))
            }
            Text(entry.by.joinToString("  ·  ") { "${it.label} ${span(it.seconds)}" }, style = Type.bodySmall)
            if (entry.focus == entry.next) Label("Counted")
            else LButton("Set focus to ${entry.next}%", { apply(listOf(entry.id)) })
        }
    }
    if (day.log.isEmpty()) return
    Text("Every visit · ${day.log.size}", style = Type.heading)
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        day.log.asReversed().take(200).forEach { visit ->
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Text(clock(visit.start), style = Type.mono)
                Column(Modifier.weight(1f)) {
                    Text(visit.label, style = Type.name.copy(fontSize = 15.sp))
                    Label(visit.device)
                }
                Text(span((visit.end - visit.start) / 1000), style = Type.name.copy(fontSize = 14.sp))
            }
        }
    }
}

@Composable
private fun DraftCard(draft: Draft, categories: List<Pair<String, String>>, act: (() -> Unit) -> Unit) {
    var panel by rememberSaveable { mutableStateOf("") }
    var title by rememberSaveable { mutableStateOf(draft.title.orEmpty()) }
    var categoryId by rememberSaveable { mutableStateOf(draft.categoryId.orEmpty()) }
    var focus by rememberSaveable { mutableStateOf(draft.focus.toString()) }
    var people by remember { mutableStateOf(emptyList<String>()) }
    var call by rememberSaveable { mutableStateOf(draft.isCall) }
    var summary by rememberSaveable { mutableStateOf("") }
    val options = listOf("" to "No category") + categories

    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Column(Modifier.weight(1f)) {
                Text(draft.label, style = Type.name)
                Label("${clock(draft.from)} – ${clock(draft.to)} · ${draft.devices.joinToString()}")
            }
            Text(length((draft.to - draft.from) / 1000), style = Type.heading)
        }
        val category = categories.firstOrNull { it.first == categoryId }?.second
        Text(
            listOfNotNull("${draft.focus}% focus", category, "not mapped".takeIf { draft.unmapped }).joinToString(" · "),
            style = Type.bodySmall,
        )
        if (draft.existing.isNotEmpty()) Text("You already have ${draft.existingNames.joinToString()}", style = Type.bodySmall)

        if (panel == "change") {
            LTextField("Title", title, { title = it.take(300) }, placeholder = draft.label)
            if (draft.taskId == null) Choice("Category", options, categoryId.takeIf { id -> options.any { it.first == id } }.orEmpty()) { categoryId = it }
            LTextField("Focus %", focus, { focus = it.filter(Char::isDigit).take(3) })
        }
        if (panel == "talk") {
            Text("No time entry is made. These minutes count as a distraction in what you were doing around them.", style = Type.bodySmall)
            LocalPeopleSlots.current?.Picker("With", people) { people = it }
            Segmented(listOf("text", "call"), if (call) "call" else "text", { call = it == "call" })
            LTextField("What about (optional)", summary, { summary = it.take(5000) })
            LButton(
                "Save interaction",
                { act { Collect.interaction(draft, people, if (call) "call" else "text", summary) } },
                Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = people.isNotEmpty(),
            )
        }

        LButton(
            if (draft.existing.isEmpty()) "Approve" else "Add in free time",
            {
                act {
                    Collect.approve(
                        draft, title.trim().ifEmpty { null }, categoryId.ifEmpty { null },
                        focus.toIntOrNull()?.coerceIn(0, 100) ?: draft.focus,
                    )
                }
            },
            Modifier.fillMaxWidth(), variant = Variant.Primary,
        )
        if (draft.existing.isNotEmpty()) {
            LButton("Count distractions on my entry", { act { Collect.applyFocus(draft.existing) } }, Modifier.fillMaxWidth())
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            LButton(if (panel == "change") "Close" else "Change", { panel = if (panel == "change") "" else "change" }, Modifier.weight(1f))
            LButton("Discard", { act { Collect.discard(draft) } }, Modifier.weight(1f), variant = Variant.Ghost)
        }
        LButton(if (panel == "talk") "Close" else "Interaction only", { panel = if (panel == "talk") "" else "talk" }, Modifier.fillMaxWidth())
    }
}

private fun browserServiceOn(context: Context) = context.getSystemService(AccessibilityManager::class.java)
    .getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
    .any { it.resolveInfo.serviceInfo.packageName == context.packageName }

@SuppressLint("BatteryLife")
@Composable
private fun SetupTab() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var looked by remember { mutableIntStateOf(0) }
    var everyRow by rememberSaveable { mutableStateOf(false) }
    var log by remember { mutableStateOf<String?>(null) }

    // Permissions are changed outside the app: look again on coming back.
    LifecycleResumeEffect(Unit) {
        looked++
        onPauseOrDispose {}
    }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { looked++ }
    fun open(action: String, ownPage: Boolean = false) {
        val intent = if (ownPage) Intent(action, Uri.parse("package:${context.packageName}")) else Intent(action)
        runCatching { context.startActivity(intent) }
            .onFailure { Toast.makeText(context, "Open it from Settings", Toast.LENGTH_LONG).show() }
    }

    Column(Modifier.fillMaxWidth().card().padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Permissions", style = Type.heading)
        if (Build.VERSION.SDK_INT < 31) {
            Text("Tracking needs Android 12 or later.", style = Type.bodySmall)
            return@Column
        }
        key(looked) {
            Permission("Usage access", UsageReader.allowed(context)) { open(Settings.ACTION_USAGE_ACCESS_SETTINGS) }
            Permission("Browser sites (accessibility)", browserServiceOn(context)) { open(Settings.ACTION_ACCESSIBILITY_SETTINGS) }
            Permission("No battery limits", context.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(context.packageName)) {
                open(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, ownPage = true)
            }
            if (Build.VERSION.SDK_INT >= 33) {
                val granted = context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
                Permission("Notification", granted) { ask.launch(Manifest.permission.POST_NOTIFICATIONS) }
            }
        }
        if (Build.VERSION.SDK_INT < 34) Text("Chrome incognito cannot be detected before Android 14: it is recorded like normal browsing.", style = Type.bodySmall)
        Text("If accessibility is greyed out: App info, menu at the top right, Allow restricted settings. On Xiaomi, also turn on Autostart in App info.", style = Type.bodySmall)
        LButton("App info", { open(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, ownPage = true) })
    }

    Column(Modifier.fillMaxWidth().card().padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("This device's log today", style = Type.heading)
        Label(Collect.status(context))
        fun read(all: Boolean) = scope.launch {
            log = withContext(Dispatchers.IO) { logText(context, all) }
        }
        LButton(if (log == null) "Show log" else "Refresh log", { read(everyRow) }, Modifier.fillMaxWidth())
        log?.let { text ->
            Text(
                if (everyRow) "Show short log" else "Show every row",
                style = Type.label,
                modifier = Modifier.clickable {
                    everyRow = !everyRow
                    read(everyRow)
                }.padding(vertical = 8.dp),
            )
            Text(text.ifEmpty { "Nothing yet" }, style = Type.mono)
        }
    }
}

@Composable
private fun Permission(name: String, done: Boolean, allow: () -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(name, style = Type.body, modifier = Modifier.weight(1f))
        if (done) Text("✓", style = Type.heading) else LButton("Allow", allow, variant = Variant.Primary)
    }
}

/** Newest first, and only as many lines as stay quick to draw. */
private fun logText(context: Context, everyRow: Boolean): String {
    runCatching { UsageReader.sync(context) }
    val rows = LogStore.readDay(context, LocalDate.now()).map {
        LogRow(
            it.getLong("ts"), it.getString("t"), it.optString("app"),
            it.optString("site"), it.optString("screen"), it.optString("kind"),
        )
    }
    val labels = mutableMapOf<String, String>()
    return timeline(rows, everyRow) { app -> labels.getOrPut(app) { TrackerService.labelOf(context, app) } }
        .asReversed()
        .take(300)
        .joinToString("\n") { (ts, text) -> "${clock(ts)}  $text" }
}
