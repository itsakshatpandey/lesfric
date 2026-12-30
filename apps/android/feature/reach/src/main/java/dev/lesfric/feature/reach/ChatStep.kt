package dev.lesfric.feature.reach

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant

private fun pasted(context: Context): String =
    context.getSystemService(android.content.ClipboardManager::class.java)
        .primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)?.toString().orEmpty()

@Composable
private fun Step(n: Int, title: String, content: @Composable () -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(26.dp).background(Tokens.tint, CircleShape), contentAlignment = Alignment.Center) {
            Text("$n", style = Type.label.copy(color = Tokens.onTint, fontWeight = Type.strong))
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(title, style = Type.body.copy(fontWeight = Type.strong))
            content()
        }
    }
}

/** A prompt to take to ChatGPT, and the box for what comes back. [name] tells one prompt from another. */
@Composable
internal fun ChatStep(
    name: String,
    load: suspend () -> Prompt,
    action: String,
    nothing: String = "Nothing to ask.",
    onReply: suspend (String) -> Unit,
) {
    val context = LocalContext.current
    val asking = rememberAction()
    val reading = rememberAction()
    var prompt by remember(name) { mutableStateOf<Prompt?>(null) }
    var copied by rememberSaveable(name) { mutableStateOf(false) }
    // Kept through leaving the app for the chat.
    var reply by rememberSaveable(name) { mutableStateOf("") }
    LaunchedEffect(name) { asking.run { prompt = load() } }

    ErrorNote(asking.error)
    val text = prompt?.prompt
    if (text == null) {
        if (asking.error == null) Quiet("Writing the prompt…") else TextLink("Try again", { asking.run { prompt = load() } })
        return
    }
    if (text.isEmpty()) return Quiet(nothing)
    Column(verticalArrangement = Arrangement.spacedBy(18.dp)) {
        Step(1, "Copy the prompt and send it to ChatGPT") {
            LButton(if (copied) "Copied. Copy again" else "Copy and open ChatGPT", {
                copy(context, "Prompt", text)
                if (!copied) openWeb(context, "https://chatgpt.com/")
                copied = true
            }, Modifier.fillMaxWidth(), variant = if (copied) Variant.Default else Variant.Primary)
        }
        Step(2, "Copy its whole answer and paste it here") {
            LTextField("ChatGPT’s answer", reply, { reply = it }, singleLine = false, minLines = 3)
            TextLink("Paste", {
                val found = pasted(context)
                // Straight after copying, the clipboard still holds the prompt.
                if (found.isBlank() || found == text) toast(context, "Copy ChatGPT’s answer first") else reply = found
            })
            ErrorNote(reading.error)
            LButton(if (reading.busy) "Reading…" else action, { reading.run { onReply(reply) } }, Modifier.fillMaxWidth(),
                variant = Variant.Primary, enabled = reply.isNotBlank() && !reading.busy)
        }
    }
}

/** Compares the waiting jobs with the resume, a batch at a time. */
@Composable
internal fun CompareSheet(reach: Reach, onDismiss: () -> Unit) {
    var round by rememberSaveable { mutableStateOf(1) }
    var done by rememberSaveable { mutableStateOf<Int?>(null) }
    var left by rememberSaveable { mutableStateOf(0) }
    Sheet("Compare jobs with your resume", onDismiss) {
        val count = done
        if (count == null) {
            Quiet("ChatGPT reads your resume beside the next jobs and says which ones suit you. Each prompt covers up to 20, best and newest first.")
            ChatStep("compare-$round", { reach.repo.comparePrompt() }, "Save the comparison", "Every job here has been compared.") {
                val read = reach.repo.compareReply(it)
                left = reach.repo.state().ai.waiting
                done = read
            }
        } else {
            Text("${plural(count, "job")} compared. " + if (left > 0) "$left still to go." else "That was all of them.", style = Type.body)
            if (left > 0) LButton("Do the next batch", {
                done = null
                round++
            }, Modifier.fillMaxWidth())
            LButton("See the jobs", onDismiss, Modifier.fillMaxWidth(), variant = Variant.Primary)
        }
    }
}
