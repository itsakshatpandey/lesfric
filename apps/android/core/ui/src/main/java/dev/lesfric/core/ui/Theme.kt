package dev.lesfric.core.ui

import androidx.compose.foundation.text.selection.LocalTextSelectionColors
import androidx.compose.foundation.text.selection.TextSelectionColors
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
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

/** The same tokens as the web app. One signal colour, everything else is greys. */
object Tokens {
    val bg = Color(0xFF0A0B0A)
    val surface = Color(0xFF111311)
    val raised = Color(0xFF171A17)
    val line = Color(0xFF262A25)
    val lineStrong = Color(0xFF383E36)
    val text = Color(0xFFECEDE6)
    val text2 = Color(0xFF9A9E93)
    val text3 = Color(0xFF6C7167)
    val signal = Color(0xFFC8F542)
    val onSignal = Color(0xFF0A0B0A)
    val danger = Color(0xFFFF5A36)
    val warn = Color(0xFFE8A838)
    val radius = 3.dp
}

@OptIn(ExperimentalTextApi::class)
private fun archivo(weight: Int, width: Float) = Font(
    R.font.archivo,
    weight = FontWeight(weight),
    variationSettings = FontVariation.Settings(FontVariation.weight(weight), FontVariation.width(width)),
)

/** Archivo at normal width, for body text. */
val UiFont = FontFamily(archivo(400, 100f), archivo(500, 100f), archivo(600, 100f))

/** Archivo stretched wide, for titles. */
val WideFont = FontFamily(archivo(600, 122f))

val MonoFont = FontFamily(
    Font(R.font.plex_mono_regular, FontWeight.Normal),
    Font(R.font.plex_mono_medium, FontWeight.Medium),
)

object Type {
    val body = TextStyle(fontFamily = UiFont, fontSize = 15.sp, lineHeight = 21.sp, color = Tokens.text)
    val bodySmall = body.copy(fontSize = 13.sp, lineHeight = 18.sp, color = Tokens.text2)
    val name = body.copy(fontSize = 17.sp, fontWeight = FontWeight.Medium)
    val title = TextStyle(fontFamily = WideFont, fontSize = 34.sp, lineHeight = 36.sp, color = Tokens.text, fontWeight = FontWeight(600))
    val heading = body.copy(fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
    val mono = TextStyle(fontFamily = MonoFont, fontSize = 12.sp, lineHeight = 16.sp, color = Tokens.text2)
    /** Small uppercase instrument label. */
    val label = mono.copy(fontSize = 10.5.sp, letterSpacing = 1.3.sp, color = Tokens.text3)
}

@Composable
fun LesfricTheme(content: @Composable () -> Unit) {
    val scheme = darkColorScheme(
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
            LocalTextSelectionColors provides TextSelectionColors(Tokens.signal, Tokens.signal.copy(alpha = 0.35f)),
            content = content,
        )
    }
}
