package dev.lesfric.feature.reach

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.network.keepShowing
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card
import java.io.File
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

internal class Loaded<T> {
    var data by mutableStateOf<T?>(null)
    var error by mutableStateOf<String?>(null)
}

/** What was read before at once, then what the server says. Again whenever [keys] change. */
@Composable
internal fun <T> load(vararg keys: Any?, fresh: Boolean = false, fetch: suspend () -> T): Loaded<T> {
    val state = remember(keys.firstOrNull()) { Loaded<T>() }
    LaunchedEffect(*keys) { keepShowing(fetch, { state.data = it }, { state.error = it }, fresh) }
    return state
}

/** One thing at a time: whether it is running, and what went wrong. */
internal class Action(private val scope: CoroutineScope) {
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<String?>(null)

    fun run(block: suspend () -> Unit) {
        if (busy) return
        busy = true
        error = null
        scope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.displayMessage()
            } finally {
                busy = false
            }
        }
    }
}

@Composable
internal fun rememberAction(): Action {
    val scope = rememberCoroutineScope()
    return remember { Action(scope) }
}

@Composable
internal fun Panel(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp), content = content)
}

@Composable
internal fun Heading(text: String) = Text(text, style = Type.heading)

@Composable
internal fun Quiet(text: String, modifier: Modifier = Modifier) = Text(text, style = Type.bodySmall, modifier = modifier)

@Composable
internal fun Warn(text: String) = Text(text, style = Type.bodySmall.copy(color = Tokens.warn, fontWeight = Type.strong))

@Composable
internal fun TextLink(text: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Text(
        text,
        style = Type.bodySmall.copy(color = Tokens.text, fontWeight = Type.strong),
        modifier = modifier.clickable(onClick = onClick).padding(vertical = 8.dp),
    )
}

@Composable
internal fun Tag(text: String, strong: Boolean = false) {
    Text(
        text,
        style = Type.label.copy(color = if (strong) Tokens.onSignal else Tokens.text2),
        modifier = Modifier.background(if (strong) Tokens.signal else Color.Transparent, Pill)
            .border(1.dp, if (strong) Color.Transparent else Tokens.lineStrong, Pill).padding(horizontal = 10.dp, vertical = 3.dp),
    )
}

/** The company's first letter on a colour that stays the same for it. */
@Composable
internal fun Monogram(name: String) {
    val hue = name.fold(0) { h, c -> (h * 31 + c.code) % 360 }.toFloat()
    val fill = if (Tokens.dark) Color.hsl(hue, 0.22f, 0.24f) else Color.hsl(hue, 0.32f, 0.90f)
    val ink = if (Tokens.dark) Color.hsl(hue, 0.45f, 0.80f) else Color.hsl(hue, 0.38f, 0.30f)
    Box(Modifier.size(40.dp).background(fill, RoundedCornerShape(11.dp)), contentAlignment = Alignment.Center) {
        Text(name.firstOrNull { it.isLetterOrDigit() }?.uppercase() ?: "?", style = Type.name.copy(color = ink))
    }
}

@Composable
private fun Badge(text: String, fill: Color, ink: Color) = Text(
    text, style = Type.label.copy(color = ink), maxLines = 1,
    modifier = Modifier.background(fill, Pill).padding(horizontal = 10.dp, vertical = 3.dp),
)

@Composable
internal fun TopBadge() = Badge("Top company", Tokens.tint, Tokens.onTint)

@Composable
internal fun VerdictBadge(job: JobHead) {
    val (text, tone) = verdictOf(job)
    when (tone) {
        Tone.Good -> Badge(text, Tokens.signal, Tokens.onSignal)
        Tone.Fair -> Badge(text, Tokens.raised, Tokens.text2)
        Tone.Doubt -> Badge(text, Tokens.warn.copy(alpha = 0.14f), Tokens.warn)
    }
}

/** Place, experience, pay and age, each on a line of its own or beside the next when there is room. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun Facts(job: JobHead, pay: String?) {
    val age = "${if (job.postedAt != null) "Posted" else "First seen"} ${ago(dateOf(job))}"
    FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
        listOfNotNull(placeText(job), experienceText(job), pay, age).forEach { text ->
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                Box(Modifier.size(5.dp).background(Tokens.signal, CircleShape))
                Text(text, style = Type.bodySmall.copy(color = Tokens.text))
            }
        }
    }
}

/** Filled for a skill on the resume, ringed when known, half while learning, hollow when missing. */
@Composable
internal fun SkillDot(state: SkillState, size: Int = 10) {
    val fill = when (state) {
        SkillState.Resume, SkillState.Known -> Tokens.signal
        SkillState.Learning -> Tokens.text3
        SkillState.Missing -> Color.Transparent
    }
    val ring = if (state == SkillState.Known) 2 else 0
    Box(Modifier.border(ring.dp, Tokens.text3, CircleShape).padding((ring * 2).dp)) {
        Box(Modifier.size(size.dp).background(fill, CircleShape).border(1.dp, Tokens.signal, CircleShape))
    }
}

@Composable
internal fun Toggle(label: String, on: Boolean, modifier: Modifier = Modifier, onChange: (Boolean) -> Unit) {
    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = Type.body, modifier = Modifier.weight(1f).padding(end = 12.dp))
        Switch(
            on, onChange,
            colors = SwitchDefaults.colors(checkedTrackColor = Tokens.signal, checkedThumbColor = Tokens.onSignal),
        )
    }
}

internal fun copy(context: Context, label: String, text: String) {
    context.getSystemService(android.content.ClipboardManager::class.java)
        .setPrimaryClip(android.content.ClipData.newPlainText(label, text))
}

internal fun toast(context: Context, text: String) = Toast.makeText(context, text, Toast.LENGTH_LONG).show()

/** Links come from job feeds, so only web addresses are opened. */
internal fun openWeb(context: Context, url: String) {
    val uri = Uri.parse(url)
    if (uri.scheme != "https" && uri.scheme != "http") return toast(context, "That isn't a web link")
    try {
        context.startActivity(Intent(Intent.ACTION_VIEW, uri))
    } catch (_: Exception) {
        toast(context, "No app can open that link")
    }
}

/** A copy in the app's cache that other apps can be given to read. */
private suspend fun cached(context: Context, pdf: Pdf): Uri = withContext(Dispatchers.IO) {
    val file = File(File(context.cacheDir, "reach").apply { mkdirs() }, pdf.name)
    file.writeBytes(pdf.bytes)
    FileProvider.getUriForFile(context, "${context.packageName}.reach.files", file)
}

private fun give(context: Context, intent: Intent, title: String) {
    try {
        context.startActivity(Intent.createChooser(intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), title))
    } catch (_: Exception) {
        toast(context, "No app can open a PDF")
    }
}

internal suspend fun viewPdf(context: Context, pdf: Pdf) =
    give(context, Intent(Intent.ACTION_VIEW).setDataAndType(cached(context, pdf), "application/pdf"), "Open resume")

internal suspend fun sharePdf(context: Context, pdf: Pdf) {
    val uri = cached(context, pdf)
    val send = Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, uri)
    send.clipData = android.content.ClipData.newRawUri(pdf.name, uri)
    give(context, send, "Share resume")
}

/**
 * Puts the resume in Downloads, where a form's file picker finds it. Before Android 10 that needs
 * a permission, so there it is offered for sharing instead.
 */
internal suspend fun savePdf(context: Context, pdf: Pdf) {
    if (Build.VERSION.SDK_INT < 29) return sharePdf(context, pdf)
    withContext(Dispatchers.IO) {
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, pdf.name)
            put(MediaStore.Downloads.MIME_TYPE, "application/pdf")
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
        }
        val resolver = context.contentResolver
        val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: error("Couldn't save the PDF")
        resolver.openOutputStream(uri)?.use { it.write(pdf.bytes) } ?: error("Couldn't save the PDF")
    }
    toast(context, "Saved ${pdf.name} to Downloads")
}
