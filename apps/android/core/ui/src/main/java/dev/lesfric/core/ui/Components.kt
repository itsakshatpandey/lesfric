package dev.lesfric.core.ui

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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

val Shape = RoundedCornerShape(Tokens.radius)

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
    val (container, content, border) = when (variant) {
        Variant.Primary -> Triple(Tokens.signal, Tokens.onSignal, Tokens.signal)
        Variant.Danger -> Triple(Color.Transparent, Tokens.danger, Tokens.lineStrong)
        Variant.Ghost -> Triple(Color.Transparent, Tokens.text2, Color.Transparent)
        Variant.Default -> Triple(Color.Transparent, Tokens.text, Tokens.lineStrong)
    }
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.defaultMinSize(minHeight = 44.dp),
        shape = Shape,
        border = BorderStroke(1.dp, border),
        contentPadding = PaddingValues(horizontal = 14.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = container,
            contentColor = content,
            disabledContainerColor = container.copy(alpha = container.alpha * 0.4f),
            disabledContentColor = content.copy(alpha = 0.4f),
        ),
    ) {
        if (leading != null) {
            leading()
            Spacer(Modifier.width(8.dp))
        }
        Text(text, style = Type.body.copy(fontWeight = if (variant == Variant.Primary) Type.heading.fontWeight else Type.name.fontWeight, color = content))
    }
}

@Composable
fun Label(text: String, modifier: Modifier = Modifier, color: Color = Tokens.text3) {
    Text(text.uppercase(), style = Type.label.copy(color = color), modifier = modifier)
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
        Label(label)
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            modifier = Modifier.fillMaxWidth().semantics { contentDescription = label },
            singleLine = singleLine,
            minLines = minLines,
            textStyle = Type.body,
            shape = Shape,
            placeholder = placeholder?.let { { Text(it, style = Type.body.copy(color = Tokens.text3)) } },
            visualTransformation = if (password) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
            keyboardOptions = KeyboardOptions(keyboardType = if (password) KeyboardType.Password else keyboardType),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = Tokens.signal,
                unfocusedBorderColor = Tokens.lineStrong,
                cursorColor = Tokens.signal,
                focusedContainerColor = Tokens.bg,
                unfocusedContainerColor = Tokens.bg,
            ),
        )
    }
}

/** A small coloured dot plus the status in mono, e.g. "● paused". */
@Composable
fun StatusLabel(status: String, modifier: Modifier = Modifier) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
        StatusDot(status)
        Text(status.replace('_', ' '), style = Type.mono.copy(fontSize = Type.label.fontSize))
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
    Row(modifier.fillMaxWidth().hairline().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        options.forEach { option ->
            val on = option == selected
            Column(
                Modifier.width(IntrinsicSize.Max).clickable { onSelect(option) }.semantics { contentDescription = "Show $option" },
            ) {
                Row(Modifier.padding(horizontal = 10.dp, vertical = 10.dp), verticalAlignment = Alignment.Bottom) {
                    Text(option.replaceFirstChar { it.uppercase() }, style = Type.bodySmall.copy(color = if (on) Tokens.text else Tokens.text2))
                    counts[option]?.let { Text(" $it", style = Type.label) }
                }
                Box(Modifier.height(1.dp).fillMaxWidth().background(if (on) Tokens.signal else Color.Transparent))
            }
        }
    }
}
