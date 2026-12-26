package dev.lesfric.feature.record

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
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
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.bouncy
import dev.lesfric.core.ui.card

/** Rises and fades in, a beat later for each place down the screen. */
@Composable
internal fun Modifier.enter(order: Int): Modifier {
    val shown = remember { Animatable(0f) }
    LaunchedEffect(Unit) { shown.animateTo(1f, tween(380, delayMillis = order.coerceAtMost(8) * 45)) }
    return graphicsLayer {
        alpha = shown.value
        translationY = (1f - shown.value) * 18.dp.toPx()
    }
}

/** A card or button that shrinks under the finger. */
@Composable
internal fun Modifier.tap(onClick: () -> Unit): Modifier {
    val source = remember { MutableInteractionSource() }
    return bouncy(source).clickable(source, indication = null, onClick = onClick)
}

/** A page with a note on it, or a folder, drawn in [ink]. */
@Composable
internal fun NoteGlyph(folder: Boolean, ink: Color = Tokens.text, size: Int = 20) {
    Canvas(Modifier.size(size.dp)) {
        val w = this.size.width
        val line = Stroke(w * 0.085f, cap = StrokeCap.Round, join = StrokeJoin.Round)
        if (folder) {
            val path = Path().apply {
                moveTo(w * 0.1f, w * 0.24f)
                lineTo(w * 0.38f, w * 0.24f)
                lineTo(w * 0.48f, w * 0.36f)
                lineTo(w * 0.9f, w * 0.36f)
                lineTo(w * 0.9f, w * 0.8f)
                lineTo(w * 0.1f, w * 0.8f)
                close()
            }
            drawPath(path, ink, style = line)
        } else {
            drawRoundRect(ink, Offset(w * 0.19f, w * 0.1f), Size(w * 0.62f, w * 0.8f), CornerRadius(w * 0.12f), style = line)
            for ((y, end) in listOf(0.34f to 0.66f, 0.5f to 0.66f, 0.66f to 0.52f)) {
                drawLine(ink, Offset(w * 0.35f, w * y), Offset(w * end, w * y), line.width, StrokeCap.Round)
            }
        }
    }
}

@Composable
internal fun Tile(folder: Boolean, size: Int = 40) {
    Box(
        Modifier.size(size.dp).background(Tokens.raised, RoundedCornerShape((size * 0.34f).dp)),
        contentAlignment = Alignment.Center,
    ) { NoteGlyph(folder, size = size / 2) }
}

/**
 * One note or folder in a list. [expanded] is null when there is nothing under it to unfold;
 * [depth] indents it under its parent.
 */
@Composable
internal fun NoteRow(
    title: String,
    folder: Boolean,
    under: String?,
    onClick: () -> Unit,
    depth: Int = 0,
    expanded: Boolean? = null,
    onToggle: () -> Unit = {},
) {
    Row(
        Modifier.fillMaxWidth().tap(onClick).heightIn(min = 60.dp)
            .padding(start = (12 + depth.coerceAtMost(4) * 22).dp, end = 6.dp, top = 8.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Tile(folder, if (depth == 0) 42 else 34)
        Column(Modifier.weight(1f)) {
            Text(
                noteName(title),
                style = if (depth == 0 || folder) Type.name else Type.body,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            if (under != null) Text(under, style = Type.label.copy(color = Tokens.text3), maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (expanded != null) {
            val turn by animateFloatAsState(if (expanded) 90f else 0f, spring(dampingRatio = 0.6f, stiffness = Spring.StiffnessMediumLow), label = "unfold")
            Box(
                Modifier.size(44.dp).tap(onToggle).semantics { contentDescription = if (expanded) "Fold $title" else "Unfold $title" },
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, Modifier.rotate(turn), tint = Tokens.text2)
            }
        }
    }
}

/** Back, and the name of where you are. */
@Composable
internal fun TopBar(onBack: () -> Unit, trailing: @Composable () -> Unit = {}, middle: @Composable () -> Unit = {}) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        IconTap(Icons.AutoMirrored.Rounded.ArrowBack, "Back", onBack)
        Box(Modifier.weight(1f).padding(horizontal = 8.dp), contentAlignment = Alignment.Center) { middle() }
        Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) { trailing() }
    }
}

@Composable
internal fun Chip(text: String, modifier: Modifier = Modifier) {
    Text(text, style = Type.label.copy(color = Tokens.text), modifier = modifier.background(Tokens.raised, Pill).padding(horizontal = 12.dp, vertical = 5.dp))
}

/** One numbered step of the copy-and-paste round trip. */
@Composable
internal fun Step(number: Int, title: String, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().enter(number).card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Box(Modifier.size(30.dp).background(Tokens.signal, CircleShape), contentAlignment = Alignment.Center) {
                Text("$number", style = Type.body.copy(color = Tokens.onSignal, fontSize = 14.sp, fontWeight = Type.heading.fontWeight))
            }
            Text(title, style = Type.name, modifier = Modifier.weight(1f))
        }
        content()
    }
}
