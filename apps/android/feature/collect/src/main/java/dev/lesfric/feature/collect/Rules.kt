package dev.lesfric.feature.collect

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Segmented
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val kinds = listOf(
    "activity" to "Counts as its own activity",
    "helper" to "Joins what is around it",
    "ignore" to "Never counted",
)

private data class Row(val name: String, val by: String, val value: String, val minutes: Long?, val rule: Rule?)

private data class Loaded(val rows: List<Row>, val settings: TimerSettings)

private fun read(): Loaded {
    val apps = Collect.apps()
    val rules = Collect.rules()
    val byKey = rules.associateBy { "${it.by}:${it.value}" }
    val used = apps.map { "${it.by}:${it.value}" }.toSet()
    val rows = apps.map { Row(it.label, it.by, it.value, it.minutes, byKey["${it.by}:${it.value}"]) } +
        rules.filter { "${it.by}:${it.value}" !in used }.map { Row(it.label ?: it.value, it.by, it.value, null, it) }
    return Loaded(rows, Collect.settings())
}

/** What was used lately and what each thing counts as, then the timer's own settings. */
@Composable
internal fun RulesTab(choices: Choices, act: Act, version: Int) {
    var loaded by remember { mutableStateOf<Loaded?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var editing by remember { mutableStateOf<Row?>(null) }
    var attempt by remember { mutableIntStateOf(0) }

    LaunchedEffect(version, attempt) {
        withContext(Dispatchers.IO) { runCatching(::read) }
            .onSuccess {
                loaded = it
                error = null
            }
            .onFailure { error = it.displayMessage() }
    }

    ErrorNote(error)
    if (error != null) LButton("Try again", { attempt++ })
    val data = loaded ?: run {
        if (error == null) Text("Loading…", style = Type.bodySmall)
        return
    }

    Text("The last 14 days. A project rule matches what is open in VS Code; a site rule covers its subdomains too.", style = Type.bodySmall)
    data.rows.forEach { row ->
        Row(Modifier.fillMaxWidth().card().clickable { editing = row }.padding(14.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Column(Modifier.weight(1f)) {
                Text(row.name, style = Type.name)
                Label("${if (row.by == "detail") "project" else row.by} ${row.value}")
            }
            Column(horizontalAlignment = androidx.compose.ui.Alignment.End) {
                Text(summary(row.rule, choices), style = Type.bodySmall)
                row.minutes?.let { Label(length(it * 60)) }
            }
        }
    }
    editing?.let { row -> RuleSheet(row, choices, act) { editing = null } }
    TimerCard(data.settings, act)
}

private fun summary(rule: Rule?, choices: Choices): String {
    if (rule == null) return "Not mapped"
    if (rule.kind != "activity") return kinds.nameOf(rule.kind).orEmpty()
    val name = choices.tasks.nameOf(rule.taskId) ?: choices.categories.nameOf(rule.categoryId) ?: "No category"
    return rule.minMinutes?.let { "$name from $it min" } ?: name
}

@Composable
private fun RuleSheet(row: Row, choices: Choices, act: Act, dismiss: () -> Unit) {
    var kind by remember { mutableStateOf(row.rule?.kind ?: "activity") }
    var label by remember { mutableStateOf(row.rule?.label.orEmpty()) }
    var categoryId by remember { mutableStateOf(row.rule?.categoryId.orEmpty()) }
    var taskId by remember { mutableStateOf(row.rule?.taskId.orEmpty()) }
    var minutes by remember { mutableStateOf(row.rule?.minMinutes?.toString().orEmpty()) }
    var shortId by remember { mutableStateOf(row.rule?.shortCategoryId.orEmpty()) }
    var auto by remember { mutableStateOf(row.rule?.auto ?: false) }

    Sheet(row.name, dismiss) {
        Choice("Kind", kinds, kind) { kind = it }
        if (kind == "activity") {
            LTextField("Title for its entries (optional)", label, { label = it.take(100) })
            Choice("Task", choices.tasks.withNone("No task"), taskId) { taskId = it }
            if (taskId.isEmpty()) Choice("Category", choices.categories.withNone("No category"), categoryId) { categoryId = it }
            LTextField(
                "Only after this many minutes in one go (optional)", minutes,
                { minutes = it.filter(Char::isDigit).take(3) }, keyboardType = KeyboardType.Number,
            )
            if (minutes.isNotEmpty()) Choice("Category when shorter", choices.categories.withNone("No category"), shortId) { shortId = it }
            Label("Approve by itself when nothing else claims the time")
            Segmented(listOf("off", "on"), if (auto) "on" else "off", { auto = it == "on" })
        }
        SheetActions("Save", {
            val after = minutes.toIntOrNull()?.coerceIn(1, 240)
            dismiss()
            act {
                Collect.saveRule(
                    Rule(
                        row.rule?.id, row.by, row.value, kind, label.trim().ifEmpty { null },
                        categoryId.ifEmpty { null }, taskId.ifEmpty { null }, after,
                        after?.let { shortId.ifEmpty { null } }, auto && kind == "activity",
                    ),
                )
            }
        }, dismiss)
        val id = row.rule?.id
        if (id != null) {
            LButton("Remove rule", {
                dismiss()
                act { Collect.deleteRule(id) }
            }, Modifier.fillMaxWidth(), variant = Variant.Danger)
        }
    }
}

@Composable
private fun TimerCard(settings: TimerSettings, act: Act) {
    var confirm by remember(settings) { mutableStateOf(settings.confirmMinutes.toString()) }
    var back by remember(settings) { mutableStateOf(settings.returnMinutes.toString().removeSuffix(".0")) }
    var idle by remember(settings) { mutableStateOf(settings.idleMinutes.toString()) }
    val next = confirm.toIntOrNull()?.takeIf { it in 1..60 }?.let { c ->
        back.toDoubleOrNull()?.takeIf { it in 0.25..10.0 }?.let { r ->
            idle.toIntOrNull()?.takeIf { it in 1..60 }?.let { TimerSettings(c, r, it) }
        }
    }

    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Timer", style = Type.heading)
        LTextField("Minutes on something else before the timer switches", confirm, { confirm = it.take(2) }, keyboardType = KeyboardType.Number)
        LTextField("Minutes back that count as having returned", back, { back = it.take(4) }, keyboardType = KeyboardType.Decimal)
        LTextField("Minutes away from all devices that end an entry", idle, { idle = it.take(2) }, keyboardType = KeyboardType.Number)
        LButton("Save", { next?.let { act { Collect.saveSettings(it) } } }, Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = next != null)
    }
}
