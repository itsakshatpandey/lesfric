package dev.lesfric.feature.reflect.chronicle.ui

import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.automirrored.rounded.List
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.input.ImeAction
import dev.lesfric.core.ui.card
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.bouncy
import dev.lesfric.feature.reflect.chronicle.data.ChronicleRepository
import dev.lesfric.feature.reflect.chronicle.domain.elapsed
import dev.lesfric.feature.reflect.chronicle.domain.label
import dev.lesfric.feature.reflect.chronicle.domain.startMs
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.ZoneId
import java.time.Instant
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.feature.reflect.chronicle.data.Entry
import dev.lesfric.feature.reflect.chronicle.domain.clock
import dev.lesfric.feature.reflect.chronicle.domain.dateOf
import dev.lesfric.feature.reflect.chronicle.domain.minutesOf

/** The running timer, or a button to start one. Sits above the section switch, on every screen. */
@Composable
fun TimerBar(repo: ChronicleRepository, timezone: String, modifier: Modifier = Modifier) {
    val zone = remember(timezone) { ZoneId.of(timezone) }
    val running by repo.timer.collectAsState()
    var sheet by remember { mutableStateOf<EntryMode?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val entry = running
    val now = rememberNow(1000, active = entry != null)

    Column(
        modifier.fillMaxWidth().animateContentSize(spring(stiffness = Spring.StiffnessMediumLow)),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (entry != null) PrevTime(repo, zone, entry)
        if (entry == null) {
            var draft by rememberSaveable { mutableStateOf("") }
            val focus = LocalFocusManager.current
            fun start() {
                if (busy) return
                busy = true
                focus.clearFocus()
                scope.launch {
                    try {
                        repo.startTimer(buildJsonObject { if (draft.isNotBlank()) put("title", draft.trim()) })
                        draft = ""
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        // The full form has room to say what went wrong.
                        sheet = EntryMode.Start
                    } finally {
                        busy = false
                    }
                }
            }
            Row(
                Modifier.fillMaxWidth().card(Tokens.surface, RoundedCornerShape(28.dp)).padding(start = 20.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                BasicTextField(
                    draft, { draft = it },
                    modifier = Modifier.weight(1f).semantics { contentDescription = "What are you working on?" },
                    singleLine = true,
                    textStyle = Type.body,
                    cursorBrush = SolidColor(Tokens.signal),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Go),
                    keyboardActions = KeyboardActions(onGo = { start() }),
                    decorationBox = { field ->
                        Box {
                            if (draft.isEmpty()) Text("What are you working on?", style = Type.body.copy(color = Tokens.text3), maxLines = 1)
                            field()
                        }
                    },
                )
                IconTap(Icons.AutoMirrored.Rounded.List, "Timer with a task or category", { sheet = EntryMode.Start }, filled = false)
                val source = remember { MutableInteractionSource() }
                Box(
                    Modifier.size(48.dp).bouncy(source).background(Tokens.signal, CircleShape)
                        .clickable(source, indication = null, enabled = !busy) { start() }
                        .semantics { contentDescription = "Start timer" },
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Rounded.PlayArrow, null, Modifier.size(28.dp), tint = Tokens.onSignal)
                }
            }
        } else {
            Row(
                Modifier.fillMaxWidth().background(Tokens.signal, RoundedCornerShape(28.dp)).padding(start = 20.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(
                    Modifier.weight(1f).clickable { sheet = EntryMode.Edit(entry) }
                        .semantics { contentDescription = "Edit the running timer" },
                ) {
                    Text(elapsed(now - entry.startMs()), style = Type.heading.copy(color = Tokens.onSignal, fontFeatureSettings = "tnum"))
                    Text(
                        if (entry.title != null || entry.tasks.isNotEmpty()) entry.label() else "Running",
                        style = Type.label.copy(color = Tokens.onSignal.copy(alpha = 0.6f)),
                        maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
                val source = remember { MutableInteractionSource() }
                Box(
                    Modifier.size(48.dp).bouncy(source).background(Tokens.onSignal, CircleShape)
                        .clickable(source, indication = null, enabled = !busy) {
                            val stale = now - entry.startMs() > 24 * 3_600_000L
                            // With a name and no task there is nothing to ask, so it stops in one tap.
                            if (entry.title != null && entry.tasks.isEmpty() && !stale) {
                                busy = true
                                scope.launch {
                                    try {
                                        repo.stopTimer()
                                    } catch (e: CancellationException) {
                                        throw e
                                    } catch (e: Exception) {
                                        sheet = EntryMode.Stop(entry)
                                    } finally {
                                        busy = false
                                    }
                                }
                            } else {
                                sheet = EntryMode.Stop(entry)
                            }
                        }
                        .semantics { contentDescription = "Stop timer" },
                    contentAlignment = Alignment.Center,
                ) {
                    Box(Modifier.size(15.dp).background(Tokens.signal, RoundedCornerShape(4.dp)))
                }
            }
        }
    }
    sheet?.let { EntrySheet(repo, zone, it, { sheet = null }) }
}

/** Starts a timer on a task in one tap. Commit shows it on each open task row. */
@Composable
fun StartTaskTimer(repo: ChronicleRepository, timezone: String, taskId: String, taskName: String) {
    val zone = remember(timezone) { ZoneId.of(timezone) }
    val running by repo.timer.collectAsState()
    var sheet by remember { mutableStateOf<EntryMode?>(null) }
    val scope = rememberCoroutineScope()
    val active = running?.tasks?.any { it.id == taskId } == true
    if (active) return
    IconTap(Icons.Rounded.PlayArrow, "Start timer: $taskName", {
        scope.launch {
            try {
                repo.startTimer(buildJsonObject { put("taskId", taskId) })
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                // The running timer may need attention first (it is over a day old).
                repo.timer.value?.let { sheet = EntryMode.Stop(it) }
            }
        }
    })
    sheet?.let { EntrySheet(repo, zone, it, { sheet = null }) }
}

/** Moves the running timer's start back to where the last finished entry of its day ended. */
@Composable
private fun PrevTime(repo: ChronicleRepository, zone: ZoneId, running: Entry) {
    val day = dateOf(Instant.parse(running.start), zone)
    val lastEnd = load(repo, day) { repo.entries(day, day) }.data.orEmpty()
        .mapNotNull { e -> e.end?.let(Instant::parse) }
        .filter { dateOf(it, zone) == day }
        .maxOrNull()
    if (lastEnd == null || lastEnd == Instant.parse(running.start)) return
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    LButton("Prev time · ${clock(minutesOf(lastEnd, zone))}", {
        error = null
        scope.launch {
            try {
                repo.updateEntry(running.id, buildJsonObject { put("start", lastEnd.toString()) })
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = describe(e)
            }
        }
    })
    ErrorNote(error)
}
