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
import androidx.compose.ui.text.font.FontStyle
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

    /** Reach has a look of its own, sage and teal with plain letters. True while it is open. */
    var calm by mutableStateOf(false)

    private fun pick(light: Long, night: Long, calmLight: Long = light, calmNight: Long = night) =
        Color(if (calm) (if (dark) calmNight else calmLight) else if (dark) night else light)

    val bg get() = pick(0xFFEFEFED, 0xFF0D0D0D, 0xFFEEF3F1, 0xFF0F1716)
    val surface get() = pick(0xFFFFFFFF, 0xFF181818, 0xFFFFFFFF, 0xFF172221)
    val raised get() = pick(0xFFF4F4F2, 0xFF242423, 0xFFF1F6F4, 0xFF21302E)
    val line get() = pick(0xFFE7E7E4, 0xFF2B2B2A, 0xFFDFE8E5, 0xFF263432)
    val lineStrong get() = pick(0xFFD5D5D1, 0xFF3E3E3C, 0xFFC8D6D2, 0xFF3A4B48)
    val text get() = pick(0xFF161616, 0xFFF1F1EE, 0xFF1D2B2A, 0xFFE6EFED)
    val text2 get() = pick(0xFF66665F, 0xFFA2A29C, 0xFF56676A, 0xFF9DB1AD)
    val text3 get() = pick(0xFF96968F, 0xFF74746F, 0xFF7F908D, 0xFF76908A)
    val signal get() = pick(0xFF161616, 0xFFF1F1EE, 0xFF1F6F66, 0xFF7FCFC0)
    val onSignal get() = pick(0xFFFFFFFF, 0xFF121212, 0xFFFFFFFF, 0xFF0C1917)
    val danger get() = pick(0xFFB8434A, 0xFFDF7C81)
    val warn get() = pick(0xFFA8762F, 0xFFD3A35E, 0xFF8A5F1D, 0xFFDCB271)
    /** A soft fill of the accent, and what is written on it. */
    val tint get() = pick(0xFFE6E6E3, 0xFF30302E, 0xFFD9EBE6, 0xFF21403B)
    val onTint get() = pick(0xFF161616, 0xFFF1F1EE, 0xFF174F49, 0xFFBFE8DF)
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

/** The serif for whatever is large. [size] picks the drawing made for that size: finer strokes when bigger. */
@OptIn(ExperimentalTextApi::class)
private fun displayFont(size: Float, weight: Int, italic: Boolean = false) = FontFamily(
    Font(
        if (italic) R.font.newsreader_italic else R.font.newsreader,
        weight = FontWeight.Normal,
        style = if (italic) FontStyle.Italic else FontStyle.Normal,
        variationSettings = FontVariation.Settings(FontVariation.weight(weight), FontVariation.Setting("opsz", size)),
    ),
)

private val TitleFont = displayFont(44f, 420)
private val HeadingFont = displayFont(20f, 460)
private val CaptionFont = displayFont(16f, 400, italic = true)

object Type {
    /** For names and choices in the UI font that should stand out from the text around them. */
    val strong = FontWeight.SemiBold
    val body get() = TextStyle(fontFamily = UiFont, fontSize = 15.sp, lineHeight = 21.sp, color = Tokens.text)
    val bodySmall get() = body.copy(fontSize = 13.sp, lineHeight = 18.sp, color = Tokens.text2)
    val name get() = body.copy(fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
    val title get() = TextStyle(fontFamily = if (Tokens.calm) UiFont else TitleFont, fontSize = if (Tokens.calm) 30.sp else 38.sp, lineHeight = if (Tokens.calm) 36.sp else 42.sp, color = Tokens.text, fontWeight = if (Tokens.calm) FontWeight.SemiBold else FontWeight.Normal, letterSpacing = (-0.6).sp)
    val heading get() = TextStyle(fontFamily = if (Tokens.calm) UiFont else HeadingFont, fontSize = if (Tokens.calm) 18.sp else 20.sp, lineHeight = 25.sp, color = Tokens.text, fontWeight = if (Tokens.calm) FontWeight.SemiBold else FontWeight.Normal, letterSpacing = (-0.2).sp)
    /** The line under the name of a section. */
    val caption get() = TextStyle(fontFamily = CaptionFont, fontSize = 15.sp, lineHeight = 19.sp, color = Tokens.text2, fontWeight = FontWeight.Normal, fontStyle = FontStyle.Italic)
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
