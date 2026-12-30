package dev.lesfric.core.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.sp
import kotlin.math.roundToInt

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

val Shape = RoundedCornerShape(Tokens.radius)
val Pill = RoundedCornerShape(percent = 50)

/** Text fields and what opens a list: squarer than buttons, so the two can be told apart. */
val FieldShape = RoundedCornerShape(14.dp)

/** A white rounded card with a hairline edge: the basic container everywhere. */
fun Modifier.card(color: Color = Tokens.surface, shape: androidx.compose.ui.graphics.Shape = Shape): Modifier =
    background(color, shape).border(1.dp, if (color == Tokens.signal) Color.Transparent else Tokens.line, shape)

/** Shrinks a little while pressed and springs back on release. */
@Composable
fun Modifier.bouncy(source: InteractionSource): Modifier {
    val pressed by source.collectIsPressedAsState()
    val scale by animateFloatAsState(if (pressed) 0.97f else 1f, spring(dampingRatio = 0.6f, stiffness = Spring.StiffnessMedium), label = "press")
    return graphicsLayer {
        scaleX = scale
        scaleY = scale
    }
}

/** A progress ring that fills up from empty, with the percentage counting alongside. */
@Composable
fun Ring(value: Float, modifier: Modifier = Modifier, size: Dp = 132.dp) {
    var target by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(value) { target = value }
    val shown by animateFloatAsState(target, tween(1100, easing = FastOutSlowInEasing), label = "ring")
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        val ink = Tokens.onSignal
        val track = Tokens.onSignal.copy(alpha = 0.12f)
        Canvas(Modifier.size(size)) {
            val w = 7.dp.toPx()
            val at = Offset(w / 2, w / 2)
            val box = Size(this.size.width - w, this.size.height - w)
            drawArc(track, 0f, 360f, false, at, box, style = Stroke(w))
            if (shown > 0f) drawArc(ink, -90f, 360f * shown, false, at, box, style = Stroke(w, cap = StrokeCap.Round))
        }
        Text("${(shown * 100).roundToInt()}%", style = Type.title.copy(color = Tokens.onSignal, fontSize = 26.sp))
    }
}

enum class Variant { Default, Primary, Danger, Ghost }

@Composable
fun LButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    variant: Variant = Variant.Default,
    enabled: Boolean = true,
    leading: (@Composable RowScope.() -> Unit)? = null,
) {
    val (container, content) = when (variant) {
        Variant.Primary -> Tokens.signal to Tokens.onSignal
        Variant.Danger -> Tokens.danger to Color.White
        Variant.Ghost -> Color.Transparent to Tokens.text2
        Variant.Default -> Tokens.surface to Tokens.text
    }
    val source = remember { MutableInteractionSource() }
    Button(
        onClick = onClick,
        enabled = enabled,
        interactionSource = source,
        modifier = modifier.bouncy(source).defaultMinSize(minHeight = 48.dp),
        shape = Pill,
        border = if (variant == Variant.Default) BorderStroke(1.dp, Tokens.line) else null,
        contentPadding = PaddingValues(horizontal = 18.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = container,
            contentColor = content,
            disabledContainerColor = container.copy(alpha = container.alpha * 0.4f),
            disabledContentColor = content.copy(alpha = 0.55f),
        ),
    ) {
        if (leading != null) {
            leading()
            Spacer(Modifier.width(8.dp))
        }
        Text(text, style = Type.body.copy(fontWeight = FontWeight.Medium, color = content))
    }
}

@Composable
fun Label(text: String, modifier: Modifier = Modifier, color: Color = Tokens.text3) {
    Text(text, style = Type.label.copy(color = color), modifier = modifier)
}

@Composable
fun LTextField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    password: Boolean = false,
    keyboardType: KeyboardType = KeyboardType.Text,
    singleLine: Boolean = true,
    minLines: Int = 1,
    placeholder: String? = null,
) {
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Label(label, color = Tokens.text2)
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            modifier = Modifier.fillMaxWidth().semantics { contentDescription = label },
            singleLine = singleLine,
            minLines = minLines,
            textStyle = Type.body,
            shape = FieldShape,
            placeholder = placeholder?.let { { Text(it, style = Type.body.copy(color = Tokens.text3)) } },
            visualTransformation = if (password) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
            keyboardOptions = KeyboardOptions(keyboardType = if (password) KeyboardType.Password else keyboardType),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = Tokens.signal,
                unfocusedBorderColor = Tokens.lineStrong,
                cursorColor = Tokens.signal,
                focusedContainerColor = Tokens.surface,
                unfocusedContainerColor = Tokens.surface,
            ),
        )
    }
}

/** A small coloured dot plus the status in mono, e.g. "● paused". */
@Composable
fun StatusLabel(status: String, modifier: Modifier = Modifier) {
    Row(
        modifier.background(Tokens.raised, Pill).padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(7.dp),
    ) {
        StatusDot(status)
        Text(status.replace('_', ' '), style = Type.label.copy(fontSize = 11.5.sp, color = Tokens.text))
    }
}

@Composable
fun StatusDot(status: String, size: Dp = 7.dp) {
    val fill = when (status) {
        "active", "started" -> Tokens.signal
        "paused" -> Tokens.warn
        "achieved", "completed" -> Tokens.text
        "abandoned", "cancelled" -> Tokens.text3
        else -> Color.Transparent
    }
    Box(Modifier.size(size).background(fill, CircleShape).border(1.dp, if (fill == Color.Transparent) Tokens.text3 else fill, CircleShape))
}

@Composable
fun ErrorNote(message: String?, modifier: Modifier = Modifier) {
    if (message == null) return
    Text(
        message,
        style = Type.bodySmall.copy(color = Tokens.danger),
        modifier = modifier.fillMaxWidth().border(1.dp, Tokens.danger, Shape).padding(10.dp),
    )
}

/** A hairline under the content, the basic separator everywhere. */
fun Modifier.hairline(color: Color = Tokens.line): Modifier = drawBehind {
    drawLine(color, Offset(0f, size.height - 0.5f), Offset(size.width, size.height - 0.5f), 1f)
}

/** The instrument-panel dot grid used behind the tree. */
fun Modifier.dotGrid(spacing: Float, offset: Offset = Offset.Zero, color: Color = Tokens.line): Modifier = drawBehind {
    if (spacing < 6f) return@drawBehind
    val startX = ((offset.x % spacing) + spacing) % spacing
    val startY = ((offset.y % spacing) + spacing) % spacing
    var x = startX
    while (x < size.width) {
        var y = startY
        while (y < size.height) {
            drawCircle(color, 1.1f, Offset(x, y))
            y += spacing
        }
        x += spacing
    }
}

@Composable
fun Tabs(options: List<String>, selected: String, onSelect: (String) -> Unit, modifier: Modifier = Modifier, counts: Map<String, Int> = emptyMap()) {
    Box(modifier.fillMaxWidth().padding(vertical = 4.dp)) {
    Row(
        Modifier.card(Tokens.surface, Pill).clip(Pill).horizontalScroll(rememberScrollState()).padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        options.forEach { option ->
            val on = option == selected
            val fill by animateColorAsState(if (on) Tokens.signal else Tokens.surface, tween(260), label = "pill")
            val ink by animateColorAsState(if (on) Tokens.onSignal else Tokens.text2, tween(260), label = "pillText")
            val source = remember { MutableInteractionSource() }
            Row(
                Modifier.bouncy(source).background(fill, Pill)
                    .clickable(source, indication = null) { onSelect(option) }
                    .semantics { contentDescription = "Show $option" }
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(option.replaceFirstChar { it.uppercase() }, style = Type.bodySmall.copy(color = ink, fontWeight = FontWeight.Medium))
                counts[option]?.let { Text("  $it", style = Type.label.copy(color = ink.copy(alpha = 0.6f))) }
            }
        }
    }
    }
}
