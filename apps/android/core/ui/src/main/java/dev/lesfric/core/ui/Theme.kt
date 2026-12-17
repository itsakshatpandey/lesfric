package dev.lesfric.core.ui

import androidx.compose.foundation.text.selection.LocalTextSelectionColors
import androidx.compose.foundation.text.selection.TextSelectionColors
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** The same tokens as the web app: white cards on light grey, charcoal for anything with weight. */
object Tokens {
    val bg = Color(0xFFF1F2F4)
    val surface = Color(0xFFFFFFFF)
    val raised = Color(0xFFF3F4F6)
    val line = Color(0xFFE6E7EA)
    val lineStrong = Color(0xFFD8DADE)
    val text = Color(0xFF222222)
    val text2 = Color(0xFF6B6D72)
    val text3 = Color(0xFFA3A6AB)
    /** Charcoal: primary buttons, progress, ticks. */
    val signal = Color(0xFF2B2B2B)
    val onSignal = Color(0xFFFFFFFF)
    val danger = Color(0xFFD9484D)
    val warn = Color(0xFFC98A3A)
    val radius = 26.dp
}

@OptIn(ExperimentalTextApi::class)
private fun jakarta(weight: Int) = Font(
    R.font.plus_jakarta_sans,
    weight = FontWeight(weight),
    variationSettings = FontVariation.Settings(FontVariation.weight(weight)),
)

val UiFont = FontFamily(jakarta(400), jakarta(500), jakarta(600), jakarta(700))

object Type {
    val body = TextStyle(fontFamily = UiFont, fontSize = 15.sp, lineHeight = 21.sp, color = Tokens.text)
    val bodySmall = body.copy(fontSize = 13.sp, lineHeight = 18.sp, color = Tokens.text2)
    val name = body.copy(fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
    val title = TextStyle(fontFamily = UiFont, fontSize = 34.sp, lineHeight = 38.sp, color = Tokens.text, fontWeight = FontWeight.SemiBold, letterSpacing = (-1).sp)
    val heading = body.copy(fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
    val mono = body.copy(fontSize = 12.5.sp, lineHeight = 17.sp, color = Tokens.text2, fontFeatureSettings = "tnum")
    val label = body.copy(fontSize = 12.5.sp, lineHeight = 17.sp, fontWeight = FontWeight.Medium, color = Tokens.text2)
}

@Composable
fun LesfricTheme(content: @Composable () -> Unit) {
    val scheme = lightColorScheme(
        primary = Tokens.signal,
        onPrimary = Tokens.onSignal,
        background = Tokens.bg,
        onBackground = Tokens.text,
        surface = Tokens.surface,
        onSurface = Tokens.text,
        surfaceContainerLow = Tokens.surface,
        surfaceContainer = Tokens.surface,
        surfaceContainerHigh = Tokens.raised,
        onSurfaceVariant = Tokens.text2,
        outline = Tokens.lineStrong,
        outlineVariant = Tokens.line,
        error = Tokens.danger,
    )
    MaterialTheme(colorScheme = scheme, typography = MaterialTheme.typography.copy(bodyLarge = Type.body)) {
        CompositionLocalProvider(
            LocalTextSelectionColors provides TextSelectionColors(Tokens.signal, Tokens.signal.copy(alpha = 0.18f)),
            content = content,
        )
    }
}
