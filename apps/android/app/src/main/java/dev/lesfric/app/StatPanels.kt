package dev.lesfric.app

import dev.lesfric.core.network.keepShowing
import android.content.Context
import androidx.compose.animation.core.tween
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.StatPanel
import dev.lesfric.core.network.StatRow
import dev.lesfric.core.network.Stats
import dev.lesfric.core.network.StatsApi
import dev.lesfric.core.network.api
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Pick
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.StatSlots
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card
import kotlinx.coroutines.delay
import java.time.LocalDate
import kotlin.math.abs

private val ranges = mapOf(
    "After December 2026" to "new", "Last 90 days" to "quarter", "Last year" to "year", "All time" to "all",
)

/** A long list shows this many until it is opened. */
private const val SHORT = 6

/** How many days until an old one counts half, by what the choice is called. */
private val fades = mapOf("1 month" to 30, "3 months" to 90, "6 months" to 180, "Never" to 0)

private val moments = mapOf("Now" to 0L, "3 months ago" to 3L, "6 months ago" to 6L, "1 year ago" to 12L)

/** A choice shared by every screen and remembered. */
private class Remembered(private val key: String, private val initial: String) {
    private var value by mutableStateOf<String?>(null)
    private fun prefs(context: Context) = context.getSharedPreferences("stats", Context.MODE_PRIVATE)
    fun load(context: Context): String = value ?: prefs(context).getString(key, null) ?: initial
    fun save(context: Context, next: String) {
        value = next
        prefs(context).edit().putString(key, next).apply()
    }
}

/** The days something needs before it counts. */
private val MinDays = Remembered("minimumDays", "20")

/** How fast old days stop counting towards a person. */
private val Fade = Remembered("fade", "3 months")

/** [version] changes whenever something has been written, so that what is shown is asked for again. */
fun statSlots(stats: StatsApi, version: @Composable () -> Int) = StatSlots { target, full, onPerson ->
    Panels(stats, target, version(), full, onPerson)
}

@Composable
private fun Panels(stats: StatsApi, target: String, version: Int, full: Boolean, onPerson: ((String) -> Unit)?) {
    var range by rememberSaveable { mutableStateOf("After December 2026") }
    var moment by rememberSaveable { mutableStateOf("Now") }
    var options by rememberSaveable { mutableStateOf(false) }
    var attempt by remember { mutableIntStateOf(0) }
    val context = LocalContext.current
    val min = MinDays.load(context)
    val fade = Fade.load(context)
    val people = target == "ranking" || target == "connect" || target.startsWith("person/")
    var shown by remember(target) { mutableStateOf<Stats?>(null) }
    var error by remember(target) { mutableStateOf<String?>(null) }
    LaunchedEffect(target, range, min, fade, moment, version, attempt) {
        keepShowing({
            val value = ranges.getValue(range)
            val days = fades.getValue(fade)
            val asOf = moments.getValue(moment).takeIf { it > 0 }?.let { LocalDate.now().minusMonths(it).toString() }
            api {
                if (target.startsWith("person/")) {
                    stats.person(target.removePrefix("person/"), value, min.toInt(), days, asOf)
                } else {
                    stats.section(target, value, min.toInt(), days, asOf)
                }
            }
        }, { shown = it }, { error = it })
    }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (target.startsWith("person/")) Text("Patterns", style = Type.heading, modifier = Modifier.padding(top = 8.dp))
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Pick("How far back", ranges.keys.toList(), range, { range = it })
            Spacer(Modifier.weight(1f))
            LButton(if (options) "Hide options" else if (moment == "Now") "Options" else "As of $moment", { options = !options }, variant = Variant.Ghost)
        }
        if (options) Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            MinDaysField(min) { MinDays.save(context, it) }
            Option("As it stood", moments.keys.toList(), moment) { moment = it }
            if (people) Option("Old days count half after", fades.keys.toList(), fade) { Fade.save(context, it) }
        }
        error?.let {
            Text(it, style = Type.bodySmall, modifier = Modifier.clickable { attempt++ }.padding(8.dp))
        }
        if (shown == null && error == null) Text("Working it out…", style = Type.bodySmall)
        shown?.panels?.forEach { panel -> key(panel.id) { PanelCard(panel, full, onPerson) } }
    }
}

@Composable
private fun Option(label: String, choices: List<String>, value: String, onChange: (String) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = Type.bodySmall, modifier = Modifier.weight(1f))
        Pick(label, choices, value, onChange)
    }
}

/** Typed freely, and applied once the typing pauses on a number of days. */
@Composable
private fun MinDaysField(value: String, onCommit: (String) -> Unit) {
    var draft by rememberSaveable(value) { mutableStateOf(value) }
    LaunchedEffect(draft) {
        val days = draft.toIntOrNull()?.coerceAtMost(365)
        if (days != null && days >= 1 && days.toString() != value) {
            delay(900)
            onCommit(days.toString())
        }
    }
    LTextField("Days needed to count", draft, { draft = it.filter(Char::isDigit).take(3) }, keyboardType = KeyboardType.Number)
}

@Composable
internal fun PanelCard(panel: StatPanel, full: Boolean, onPerson: ((String) -> Unit)?, share: Boolean = false) {
    var open by rememberSaveable { mutableStateOf(false) }
    Column(
        Modifier.fillMaxWidth().card().animateContentSize(tween(220)).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(panel.title, style = Type.heading)
        Text(panel.hint, style = Type.bodySmall)
        if (panel.rows.isEmpty()) Text(panel.empty, style = Type.bodySmall)
        // The full list is long, but a few hundred rows of text are cheap enough to lay out.
        val rows = if (full || open) panel.rows else panel.rows.take(SHORT)
        rows.forEachIndexed { index, row -> Entry(row, if (full) index + 1 else null, onPerson, share) }
        if (!full && panel.rows.size > SHORT) {
            Text(
                if (open) "Show fewer" else "Show all ${panel.rows.size}",
                style = Type.label.copy(color = Tokens.text, fontWeight = Type.strong),
                modifier = Modifier.clickable { open = !open }.padding(vertical = 6.dp),
            )
        }
    }
}

@Composable
private fun Entry(row: StatRow, place: Int?, onPerson: ((String) -> Unit)?, share: Boolean) {
    val person = row.personId
    val tap = if (person != null && onPerson != null) Modifier.clickable { onPerson(person) } else Modifier
    Row(Modifier.fillMaxWidth().then(tap), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        if (place != null) Text("$place", style = Type.label, modifier = Modifier.width(24.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(row.label, style = Type.body.copy(fontWeight = Type.strong), modifier = Modifier.weight(1f))
                Text(row.value, style = Type.mono.copy(color = Tokens.text))
            }
            row.score?.let { if (share) Share(it.toFloat()) else Diverging(it.toFloat()) }
            val note = listOfNotNull("few days".takeIf { row.thin }, row.note).joinToString(" · ")
            if (note.isNotEmpty()) Text(note, style = Type.label)
        }
    }
}

/** A bar out from the middle: to the right for up, to the left and lighter for down. */
@Composable
private fun Diverging(score: Float) {
    val length = abs(score).coerceIn(0f, 1f)
    Box(Modifier.fillMaxWidth().height(8.dp).clip(Pill).background(Tokens.raised)) {
        Row(Modifier.fillMaxWidth().fillMaxHeight()) {
            Box(Modifier.weight(1f).fillMaxHeight(), contentAlignment = Alignment.CenterEnd) {
                if (score < 0) Box(Modifier.fillMaxWidth(length).fillMaxHeight().background(Tokens.text2, Pill))
            }
            Spacer(Modifier.width(1.dp).fillMaxHeight().background(Tokens.lineStrong))
            Box(Modifier.weight(1f).fillMaxHeight()) {
                if (score > 0) Box(Modifier.fillMaxWidth(length).fillMaxHeight().background(Tokens.signal, Pill))
            }
        }
    }
}

/** A bar for a share of the largest. */
@Composable
private fun Share(share: Float) {
    Box(Modifier.fillMaxWidth().height(6.dp).clip(Pill).background(Tokens.raised)) {
        Box(Modifier.fillMaxWidth(share.coerceIn(0f, 1f)).fillMaxHeight().background(Tokens.signal, Pill))
    }
}
