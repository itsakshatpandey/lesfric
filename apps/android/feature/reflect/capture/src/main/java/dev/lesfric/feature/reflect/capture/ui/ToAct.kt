package dev.lesfric.feature.reflect.capture.ui

import dev.lesfric.core.ui.unsaved
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import dev.lesfric.feature.reflect.capture.data.CaptureRepository
import dev.lesfric.feature.reflect.capture.data.Thought
import java.time.ZoneId

/** The thoughts marked as something to do: open ones, then the ones ticked off. */
@Composable
internal fun ToActList(repo: CaptureRepository, zone: ZoneId) {
    val loaded = load(repo, "to-act") { repo.actionable() }
    var editing by remember { mutableStateOf<Thought?>(null) }
    var adding by remember { mutableStateOf(false) }
    var showDone by remember { mutableStateOf(false) }
    val all = loaded.data.orEmpty().filter { it.actionable }
    val (done, open) = all.partition { it.doneAt != null }

    @Composable
    fun Item(thought: Thought) {
        val finished = thought.doneAt != null
        Row(
            Modifier.fillMaxWidth().unsaved(thought.id).card().padding(start = 8.dp, end = 12.dp, top = 6.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(
                Modifier.size(44.dp)
                    .clickable { repo.setThoughtDoneSoon(thought.id, !finished) }
                    .semantics { contentDescription = "${if (finished) "Not done" else "Done"}: ${thought.text.take(80)}" },
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    Modifier.size(28.dp).background(if (finished) Tokens.signal else Tokens.raised, CircleShape)
                        .border(2.dp, if (finished) Tokens.signal else Tokens.lineStrong, CircleShape),
                    contentAlignment = Alignment.Center,
                ) { if (finished) Icon(Icons.Rounded.Check, null, Modifier.size(17.dp), tint = Tokens.onSignal) }
            }
            Column(Modifier.weight(1f).clickable { editing = thought }.padding(vertical = 8.dp)) {
                Text(
                    thought.text,
                    style = Type.body.copy(
                        color = if (finished) Tokens.text3 else Tokens.text,
                        textDecoration = if (finished) TextDecoration.LineThrough else null,
                    ),
                )
                if (thought.taskId != null) Text("Made into a task", style = Type.label)
            }
            if (thought.taskId == null && !finished) LButton("Task", { repo.makeTaskSoon(thought) }, variant = Variant.Ghost)
        }
    }

    LButton("+  New thing to act on", { adding = true }, Modifier.fillMaxWidth(), variant = Variant.Primary)
    ErrorNote(loaded.error)
    if (loaded.data != null && open.isEmpty()) Text("Nothing waiting. Mark a thought to act on and it shows up here.", style = Type.bodySmall)
    open.forEach { key(it.id) { Item(it) } }
    if (done.isNotEmpty()) {
        Label("${if (showDone) "▾" else "▸"}  Done (${done.size})", Modifier.fillMaxWidth().clickable { showDone = !showDone }.padding(vertical = 8.dp))
        if (showDone) done.forEach { key(it.id) { Item(it) } }
    }
    if (adding) ThoughtSheet(repo, zone, null, emptyList(), onDismiss = { adding = false }, initialActionable = true)
    editing?.let { ThoughtSheet(repo, zone, it, emptyList(), onDismiss = { editing = null }) }
}
