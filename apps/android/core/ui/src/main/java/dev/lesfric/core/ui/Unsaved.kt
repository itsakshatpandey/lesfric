package dev.lesfric.core.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.changedToDown
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Remembered
import dev.lesfric.core.network.Unsaved
import dev.lesfric.core.network.isNew
import kotlinx.coroutines.delay

/** A cloud with an arrow going up, drawn in a square of 24. */
private val cloud by lazy {
    PathParser().parsePathString("M12 13v8M8 17l4-4 4 4M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2").toPath()
}

/**
 * Marks the thing with [id] while it isn't saved: dimmed, with a cloud in its corner. One that is
 * new can't be opened or changed until the server has it. Goes before the thing's background.
 */
@Composable
fun Modifier.unsaved(id: String, ink: Color = Tokens.text): Modifier {
    val items by Unsaved.items.collectAsState()
    val new = isNew(id)
    if (!new && items.none { it.id == id && it.error == null }) return this
    val pulse by rememberInfiniteTransition(label = "unsaved")
        .animateFloat(1f, 0.35f, infiniteRepeatable(tween(600), RepeatMode.Reverse), label = "unsaved")
    val marked = semantics { stateDescription = "Not saved yet" }.drawWithContent {
        drawContent()
        val size = 16.dp.toPx()
        val gap = 5.dp.toPx()
        val left = this.size.width - size - gap
        withTransform({
            translate(left, gap)
            scale(size / 24, size / 24, androidx.compose.ui.geometry.Offset.Zero)
        }) {
            drawPath(cloud, ink, alpha = pulse, style = Stroke(2.4f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
    }.graphicsLayer { alpha = 0.62f }
    if (!new) return marked
    return marked.pointerInput(Unit) {
        awaitPointerEventScope {
            // Only the touch itself, so that the list still scrolls from here.
            while (true) awaitPointerEvent(PointerEventPass.Initial).changes.forEach { if (it.changedToDown()) it.consume() }
        }
    }
}

/** What isn't saved, on every screen: the form that sent it has already closed. */
@Composable
fun UnsavedTray(modifier: Modifier = Modifier) {
    val items by Unsaved.items.collectAsState()
    if (items.isEmpty()) return
    Column(modifier.fillMaxWidth().heightIn(max = 260.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        // By what is being saved: a retry is the same one again.
        items.forEach { item -> key(item.key) { TrayRow(item) } }
    }
}

@Composable
private fun TrayRow(item: Unsaved.Item) {
    // A quick save is marked on its own row, and is over before this would be read.
    var late by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        delay(1_500)
        late = true
    }
    val error = item.error
    if (error == null && !late) return
    Row(
        Modifier.fillMaxWidth().card(Tokens.surface).border(if (error == null) 1.dp else 2.dp, if (error == null) Tokens.lineStrong else Tokens.signal, Shape)
            .padding(start = 16.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Column(Modifier.weight(1f).padding(vertical = 4.dp)) {
            Text(item.name, style = Type.name, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(if (error == null) "Saving…" else "Not saved: $error", style = Type.label.copy(color = Tokens.text2), maxLines = 3, overflow = TextOverflow.Ellipsis)
        }
        if (error != null) {
            LButton("Discard", { Unsaved.discard(item) }, variant = Variant.Ghost)
            LButton("Retry", { Unsaved.retry(item) })
        }
    }
}

/** A thin line that runs while the server is being waited for, if that takes a moment. */
@Composable
fun LoadingBar(modifier: Modifier = Modifier) {
    val asking by Remembered.asking.collectAsState()
    val busy = asking > 0
    var shown by remember { mutableStateOf(false) }
    LaunchedEffect(busy) {
        // One read often follows another, and the line shouldn't blink in between.
        delay(150)
        shown = busy
    }
    if (shown) LinearProgressIndicator(modifier.fillMaxWidth().heightIn(max = 3.dp), color = Tokens.signal, trackColor = Tokens.line)
}
