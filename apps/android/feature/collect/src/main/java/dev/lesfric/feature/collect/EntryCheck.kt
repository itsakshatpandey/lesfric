package dev.lesfric.feature.collect

import android.widget.Toast
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/** An entry that was just saved, by its id and when it started. */
data class SavedEntry(val id: String, val start: String)

/**
 * After an entry is saved, looks at what every device did meanwhile. If anything pulled attention
 * away it asks which of it counts, and sets the focus. Does nothing where the server has Collect
 * switched off.
 */
@Composable
fun EntryCheck(saved: Flow<SavedEntry>, zone: ZoneId) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var asked by remember { mutableStateOf<Pair<Affected, LocalDate>?>(null) }
    LaunchedEffect(saved, zone) {
        saved.collect { entry ->
            val date = Instant.parse(entry.start).atZone(zone).toLocalDate()
            val found = withContext(Dispatchers.IO) {
                if (runCatching { Collect.settings() }.isFailure) return@withContext null
                // This phone's own last minutes are sent first, so that they are in the answer.
                runCatching { UsageReader.sync(context) }
                Collect.upload(context)
                Collect.day(context, date)?.affected?.firstOrNull { it.id == entry.id }
            }
            // Already counted, or so little that ticking it changes nothing.
            if (found != null && found.focus != found.next && found.focusWith(found.by.map { it.label }.toSet()) < 100) {
                asked = found to date
            }
        }
    }
    val (entry, date) = asked ?: return
    var ticked by remember(entry) { mutableStateOf(entry.by.filter { it.counted }.map { it.label }.toSet()) }
    val close = { asked = null }
    Sheet("What distracted you?", close) {
        Label("${entry.label} · ${clock(entry.start)} – ${clock(entry.end)}")
        val was = entry.focus?.let { ", now $it%" }.orEmpty()
        Text("${entry.focusWith(ticked)}% focus$was", style = Type.heading)
        entry.by.forEach { item ->
            val on = item.label in ticked
            fun flip() {
                ticked = if (on) ticked - item.label else ticked + item.label
            }
            Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable { flip() }, verticalAlignment = Alignment.CenterVertically) {
                Checkbox(on, { flip() }, colors = CheckboxDefaults.colors(checkedColor = Tokens.signal, checkmarkColor = Tokens.onSignal))
                Text(item.label, style = Type.body, modifier = Modifier.weight(1f))
                Text(span(item.seconds), style = Type.name)
            }
        }
        SheetActions(
            "Set focus to ${entry.focusWith(ticked)}%",
            {
                val left = entry.by.map { it.label }.filter { it !in ticked }
                val counted = ticked.toList()
                close()
                scope.launch {
                    val failure = withContext(Dispatchers.IO) {
                        runCatching {
                            Collect.allow(entry.deviceId, entry.startIso, entry.endIso, left, counted)
                            Collect.applyFocus(date, listOf(entry.id))
                        }.exceptionOrNull()
                    }
                    if (failure != null) Toast.makeText(context, failure.displayMessage(), Toast.LENGTH_LONG).show()
                }
            },
            close,
        )
    }
}
