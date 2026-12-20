package dev.lesfric.core.ui

import android.app.Activity
import android.content.Context
import android.os.Build
import android.view.WindowInsetsController
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.text.selection.LocalTextSelectionColors
import androidx.compose.foundation.text.selection.TextSelectionColors
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Light or dark. Follows the system until the user picks one. */
object ThemeSetting {
    private const val FILE = "lesfric.theme"
    private const val KEY = "dark"
    private var chosen by mutableStateOf<Boolean?>(null)
    private var loaded = false

    internal fun resolve(context: Context, system: Boolean): Boolean {
        if (!loaded) {
            loaded = true
            val prefs = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
            if (prefs.contains(KEY)) chosen = prefs.getBoolean(KEY, false)
        }
        return chosen ?: system
    }

    fun set(context: Context, dark: Boolean) {
        chosen = dark
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit().putBoolean(KEY, dark).apply()
    }
}

/** The same tokens as the web app. Ink ("signal") is near-black in light and near-white in dark. */
object Tokens {
    var dark by mutableStateOf(false)
        internal set

    private fun pick(light: Long, night: Long) = Color(if (dark) night else light)

    val bg get() = pick(0xFFE9EBEF, 0xFF08090B)
    val surface get() = pick(0xFFFBFCFD, 0xFF17191F)
    val raised get() = pick(0xFFEFF1F4, 0xFF22252D)
    val line get() = pick(0xFFE1E4E9, 0xFF2A2E37)
    val lineStrong get() = pick(0xFFCFD3DA, 0xFF3A404C)
    val text get() = pick(0xFF101216, 0xFFEEF0F4)
    val text2 get() = pick(0xFF646A75, 0xFF9AA1AE)
    val text3 get() = pick(0xFF9BA1AC, 0xFF666E7C)
    val signal get() = pick(0xFF111317, 0xFFEEF0F4)
    val onSignal get() = pick(0xFFFFFFFF, 0xFF0B0C0F)
    val danger = Color(0xFFD9484D)
    val warn = Color(0xFFC98A3A)
    val good = Color(0xFF7FA88A)
    val bad = Color(0xFFC07F86)
    val radius = 20.dp
}

@OptIn(ExperimentalTextApi::class)
private fun uiFont(weight: Int) = Font(
    R.font.geist,
    weight = FontWeight(weight),
    variationSettings = FontVariation.Settings(FontVariation.weight(weight)),
)

val UiFont = FontFamily(uiFont(400), uiFont(500), uiFont(600), uiFont(700))

object Type {
    val body get() = TextStyle(fontFamily = UiFont, fontSize = 15.sp, lineHeight = 21.sp, color = Tokens.text)
    val bodySmall get() = body.copy(fontSize = 13.sp, lineHeight = 18.sp, color = Tokens.text2)
    val name get() = body.copy(fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
    val title get() = TextStyle(fontFamily = UiFont, fontSize = 34.sp, lineHeight = 38.sp, color = Tokens.text, fontWeight = FontWeight.SemiBold, letterSpacing = (-1).sp)
    val heading get() = body.copy(fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
    val mono get() = body.copy(fontSize = 12.5.sp, lineHeight = 17.sp, color = Tokens.text2, fontFeatureSettings = "tnum")
    val label get() = body.copy(fontSize = 12.5.sp, lineHeight = 17.sp, fontWeight = FontWeight.Medium, color = Tokens.text2)
}

@Composable
fun LesfricTheme(content: @Composable () -> Unit) {
    val dark = ThemeSetting.resolve(LocalContext.current, isSystemInDarkTheme())
    Tokens.dark = dark
    val view = LocalView.current
    if (!view.isInEditMode) SideEffect {
        val window = (view.context as? Activity)?.window
        if (window != null && Build.VERSION.SDK_INT >= 30) {
            val bars = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            window.insetsController?.setSystemBarsAppearance(if (dark) 0 else bars, bars)
        }
    }
    val base = if (dark) darkColorScheme() else lightColorScheme()
    val scheme = base.copy(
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
