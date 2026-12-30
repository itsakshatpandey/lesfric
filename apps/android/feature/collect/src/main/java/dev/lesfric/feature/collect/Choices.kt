package dev.lesfric.feature.collect

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant

/** Runs a change off the main thread, says what went wrong, and reads the day again. */
internal typealias Act = (() -> Unit) -> Unit

/** Categories and open tasks, as id to name. */
data class Choices(
    val categories: List<Pair<String, String>> = emptyList(),
    val tasks: List<Pair<String, String>> = emptyList(),
)

internal fun List<Pair<String, String>>.withNone(none: String) = listOf("" to none) + this

/** The tasks to pick from, with the chosen one among them even if it is no longer open. */
internal fun Choices.tasksWith(chosen: String) =
    tasks.withNone("No task").let { if (it.any { task -> task.first == chosen }) it else it + (chosen to "Its current task") }

internal fun List<Pair<String, String>>.nameOf(id: String?) = firstOrNull { it.first == id }?.second

/**
 * What pulled attention away in one stretch. Tap one to choose which of them really count:
 * all start out ticked, and the unticked ones are left out of the focus.
 */
@Composable
internal fun DistractionChoice(items: List<Distraction>, save: (excluded: List<String>) -> Unit) {
    if (items.isEmpty()) return
    var ticked by remember { mutableStateOf<Set<String>?>(null) }
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        items.forEach { item ->
            Text(
                "${item.label} ${span(item.seconds)}",
                style = Type.bodySmall.copy(
                    color = if (item.counted) Tokens.text else Tokens.text3,
                    textDecoration = if (item.counted) TextDecoration.None else TextDecoration.LineThrough,
                ),
                modifier = Modifier.background(Tokens.raised, Pill)
                    .clickable { ticked = items.filter { it.counted }.map { it.label }.toSet() }
                    .padding(horizontal = 12.dp, vertical = 10.dp),
            )
        }
    }
    val chosen = ticked ?: return
    Sheet("What counts as distraction", { ticked = null }) {
        Text("Ticked ones count against focus. Untick what was really part of what you were doing.", style = Type.bodySmall)
        items.forEach { item ->
            val on = item.label in chosen
            fun flip() {
                ticked = if (on) chosen - item.label else chosen + item.label
            }
            Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable { flip() }, verticalAlignment = Alignment.CenterVertically) {
                Checkbox(on, { flip() }, colors = CheckboxDefaults.colors(checkedColor = Tokens.signal, checkmarkColor = Tokens.onSignal))
                Text(item.label, style = Type.body, modifier = Modifier.weight(1f))
                Text(span(item.seconds), style = Type.name)
            }
        }
        SheetActions(
            "Save",
            {
                ticked = null
                save(items.filter { it.label !in chosen }.map { it.label })
            },
            { ticked = null },
        )
    }
}

/** A device's running timer: what it is, what pulls away from it, and what can be done. */
@Composable
internal fun LiveTimer(live: Live, device: String?, entries: List<Entry>, choices: Choices, act: Act) {
    var editing by remember { mutableStateOf(false) }
    var timing by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        LiveCard(live, device)
        DistractionChoice(live.by) { excluded ->
            act { Collect.allow(live.deviceId, live.start, null, excluded) }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            LButton("Edit activity", { editing = true }, Modifier.weight(1f))
            LButton("Times", { timing = true }, Modifier.weight(1f))
            LButton("Stop", { act { Collect.stopTimer(live.deviceId) } }, Modifier.weight(1f))
        }
    }
    if (editing) ActivitySheet(live, choices, act) { editing = false }
    if (timing) TimesSheet(live, entries, act) { timing = false }
}

/** Moves where the running timer starts or ends, and settles where it crosses logged entries. */
@Composable
private fun TimesSheet(live: Live, entries: List<Entry>, act: Act, dismiss: () -> Unit) {
    val start = live.since
    var from by remember { mutableStateOf(clock(start)) }
    var to by remember { mutableStateOf("") }
    /** The entry that ended last before the timer began. */
    val before = entries.filter { it.end != null && it.end < start }.maxByOrNull { it.end ?: 0 }
    /** Entries still going when the timer began. */
    val across = entries.filter { it.start < start && (it.end == null || it.end > start) }

    /** A time of day as the latest such moment, so one from before midnight means yesterday. */
    fun moment(value: String): Instant? {
        val time = runCatching { LocalTime.parse(value.trim().padStart(5, '0')) }.getOrNull() ?: return null
        val today = LocalDate.now().atTime(time).atZone(ZoneId.systemDefault())
        return (if (today.toInstant().isAfter(Instant.now())) today.minusDays(1) else today).toInstant()
    }

    Sheet("Times", dismiss) {
        LTextField("Started (HH:mm)", from, { from = it.take(5) })
        LTextField("Ended (HH:mm, empty while it runs)", to, { to = it.take(5) })
        val began = moment(from)
        val ended = moment(to)
        val moved = from != clock(start)
        SheetActions(
            "Save",
            {
                dismiss()
                act {
                    if (moved && began != null) Collect.moveStart(live, began)
                    if (ended != null) Collect.stopTimerAt(live.deviceId, ended)
                }
            },
            dismiss,
            enabled = began != null && (moved || ended != null) && (to.isBlank() || ended?.toEpochMilli()?.let { it > start } == true),
        )
        val last = before?.end
        if (before != null && last != null) {
            LButton(
                "Start at ${clock(last)}, when “${before.label}” ended",
                {
                    dismiss()
                    act { Collect.moveStart(live, Instant.ofEpochMilli(last)) }
                },
                Modifier.fillMaxWidth(),
            )
        }
        across.forEach { entry ->
            LButton(
                "End “${entry.label}” at ${clock(start)}",
                {
                    dismiss()
                    act { Collect.cutEntry(entry.id, Instant.ofEpochMilli(start)) }
                },
                Modifier.fillMaxWidth(),
            )
        }
    }
}

/** Says what the running timer really is. */
@Composable
private fun ActivitySheet(live: Live, choices: Choices, act: Act, dismiss: () -> Unit) {
    var title by remember { mutableStateOf(live.title.orEmpty()) }
    var categoryId by remember { mutableStateOf(live.categoryId.orEmpty()) }
    var taskId by remember { mutableStateOf(live.taskId.orEmpty()) }
    val named = title.trim().ifEmpty { null } ?: choices.tasks.nameOf(taskId) ?: choices.categories.nameOf(categoryId)

    Sheet("What you are doing", dismiss) {
        LTextField("Activity", title, { title = it.take(300) }, placeholder = "Watching lecture")
        Choice("Task", choices.tasks.withNone("No task"), taskId) { taskId = it }
        if (taskId.isEmpty()) Choice("Category", choices.categories.withNone("No category"), categoryId) { categoryId = it }
        Label("Everything until this timer ends is counted as this.")
        SheetActions(
            "Save",
            {
                val name = named ?: return@SheetActions
                dismiss()
                act { Collect.setActivity(live, name, categoryId.ifEmpty { null }, taskId.ifEmpty { null }) }
            },
            dismiss,
            enabled = named != null,
        )
        val activity = live.activityId
        if (activity != null) {
            LButton(
                "Back to automatic",
                {
                    dismiss()
                    act { Collect.deleteActivity(activity) }
                },
                Modifier.fillMaxWidth(), variant = Variant.Ghost,
            )
        }
    }
}
