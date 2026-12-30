package dev.lesfric.core.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * The drawings behind each section, and the skies of the Reflect day page. Same art as the web.
 * The ones with [daylight] turn to night in the dark theme: the same shapes, far darker.
 */
enum class Place(internal val top: Long, internal val bottom: Long, internal val daylight: Boolean) {
    Mountains(0xFFDCDEE0, 0xFFF8F8F7, true),
    Sea(0xFFD3D5D8, 0xFFF3F3F2, true),
    Village(0xFF1F2023, 0xFF63666B, false),
    Lake(0xFF121315, 0xFF3A3C40, false),
    Stars(0xFF101113, 0xFF393B3F, false),
    Sunrise(0xFFC4C7CB, 0xFFF8F7F5, true),
    Day(0xFFE2E4E6, 0xFFFBFBFA, true),
    Dusk(0xFF3D4044, 0xFFA9ABAD, false),
    Night(0xFF111214, 0xFF36383C, false),
}

/** Every path is parsed once: the drawings move, so they are drawn again on each frame. */
private val parsed = HashMap<String, Path>()

private fun path(d: String) = parsed.getOrPut(d) { PathParser().parsePathString(d).toPath() }

private const val NIGHT = 0.24f

private fun Place.color(value: Long): Color {
    val c = Color(value)
    return if (daylight && Tokens.dark) Color(c.red * NIGHT, c.green * NIGHT, c.blue * NIGHT) else c
}

/** What stands out against the land: dark by day, moonlit at night. */
private val figure get() = if (Tokens.dark) Color(0xFFD6D6D1) else Color(0xFF1B1C1E)

private val Stars = listOf(
    560f to 62f, 655f to 128f, 745f to 100f, 845f to 144f, 955f to 112f,
    1040f to 128f, 1150f to 98f, 615f to 142f, 900f to 40f, 1010f to 66f,
)

/** For the day page, where the rating is written lower down: none where the words are. */
private val Evening = listOf(560f to 24f, 655f to 128f, 700f to 50f, 745f to 100f, 1150f to 98f, 1178f to 62f, 1040f to 14f)

private class Scene(val scope: DrawScope, val place: Place, val t: Float) {
    private val bright = place.daylight && !Tokens.dark
    private val twinkle = 0.35f + t * 0.6f

    fun orb(x: Float, y: Float, r: Float) = with(scope) {
        val at = Offset(x, y)
        drawCircle(
            Brush.radialGradient(
                0f to Color.White.copy(alpha = if (bright) 0.9f else 0.26f),
                0.45f to Color.White.copy(alpha = if (bright) 0.35f else 0.07f),
                1f to Color.White.copy(alpha = 0f),
                center = at, radius = r * 5.5f,
            ),
            r * 5.5f, at,
        )
        drawCircle(Color(0xFFFDFDFB), r, at)
    }

    fun stars(at: List<Pair<Float, Float>> = Stars) = with(scope) {
        at.forEachIndexed { i, (x, y) ->
            drawCircle(Color.White.copy(alpha = if (i % 2 == 0) twinkle else 1.3f - twinkle), if (i % 3 == 0) 2.2f else 1.6f, Offset(x, y))
        }
    }

    /** One crest, darkest along its top and dissolving into mist below. */
    fun ridge(d: String, from: Long, to: Long) {
        val shape = path(d)
        scope.drawPath(shape, Brush.verticalGradient(listOf(place.color(from), place.color(to)), shape.getBounds().top, 240f))
    }

    fun hills(far: Long, mid: Long, near: Long, mist: Long) {
        ridge(Ridges.FarHill, far, mist)
        ridge(Ridges.MidHill, mid, mist)
        ridge(Ridges.NearHill, near, mid)
    }

    /** Light lying on water: x, y and length of each glint, fading further down. */
    fun glints(vararg at: Triple<Float, Float, Float>) = at.forEachIndexed { i, (x, y, length) ->
        val alpha = (0.85f - i * 0.12f) * (0.6f + 0.4f * if (i % 2 == 0) t else 1 - t)
        scope.drawLine(Color.White.copy(alpha = alpha.coerceIn(0.08f, 1f)), Offset(x, y), Offset(x + length, y), 1.6f, StrokeCap.Round)
    }

    fun house(x: Float, y: Float, s: Float, light: Float) = scope.withTransform({
        translate(x, y)
        scale(s, s, Offset.Zero)
    }) {
        drawPath(path("M0 18 21 0l21 18v40H0z"), Color(0xFF17181A))
        drawRect(Color(0xFFFDFDFB).copy(alpha = light), Offset(10f, 25f), Size(7f, 9f))
        drawRect(Color(0xFFFDFDFB).copy(alpha = light), Offset(25f, 25f), Size(7f, 9f))
    }

    fun draw() = with(scope) {
        when (place) {
            Place.Mountains -> {
                orb(905f, 122f, 14f)
                ridge(Ridges.FarRange, 0xFFC9CBCE, 0xFFF4F4F3)
                ridge(Ridges.Peak, 0xFF8F9296, 0xFFECEBEA)
                drawLine(figure, Offset(1020f, 125f), Offset(1020f, 104f), 1.8f, StrokeCap.Round)
                val tip = 14f + t * 2.5f
                val flag = Path().apply { moveTo(1020.6f, 104.4f); lineTo(1020.6f + tip, 109f); lineTo(1020.6f, 113.8f); close() }
                drawPath(flag, figure)
                ridge(Ridges.NearRange, 0xFF5F6266, 0xFFCFD0D1)
                ridge(Ridges.Foothill, 0xFF303235, 0xFF6B6E72)
            }
            Place.Sea -> {
                orb(880f, 156f, 27f)
                drawRect(
                    Brush.verticalGradient(listOf(place.color(0xFFC6C9CC), place.color(0xFF898D92)), 160f, 240f),
                    Offset(0f, 160f), Size(1200f, 80f),
                )
                glints(Triple(855f, 165f, 50f), Triple(862f, 171f, 36f), Triple(852f, 178f, 34f), Triple(866f, 186f, 34f), Triple(858f, 195f, 44f), Triple(870f, 206f, 28f))
                withTransform({ translate(0f, t * 3f) }) {
                    drawPath(path("M1048 116v52h-30q22-22 30-52z"), figure)
                    drawPath(path("M1052 126v42h23q-15-16-23-42z"), figure.copy(alpha = 0.7f))
                    drawPath(path("M1010 172h72q-8 11-20 11h-40q-9 0-12-11z"), figure)
                }
                val swell = Color.White.copy(alpha = if (Tokens.dark) 0.16f else 0.45f)
                withTransform({ translate(t * 60f, 0f) }) {
                    drawPath(path("M-200 200q50-7 100 0t100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0"), swell, style = Stroke(1.6f))
                }
                withTransform({ translate(-t * 40f, 0f) }) {
                    drawPath(path("M-300 222q75-9 150 0t150 0 150 0 150 0 150 0 150 0 150 0 150 0 150 0 150 0"), swell, style = Stroke(1.6f))
                }
            }
            Place.Village -> {
                stars()
                orb(1146f, 124f, 14f)
                ridge(Ridges.FarHill, 0xFF4A4D51, 0xFF6D7074)
                ridge(Ridges.MidHill, 0xFF2F3134, 0xFF4A4D51)
                house(884f, 180f, 0.8f, 1.3f - twinkle)
                house(934f, 166f, 1.02f, 0.6f + twinkle * 0.4f)
                house(996f, 182f, 0.76f, 1.3f - twinkle)
                house(1052f, 172f, 0.94f, 0.6f + twinkle * 0.4f)
                ridge(Ridges.NearHill, 0xFF17181A, 0xFF232427)
            }
            Place.Lake -> {
                stars()
                orb(900f, 126f, 16f)
                ridge(Ridges.FarRange, 0xFF35373B, 0xFF212225)
                drawRect(Color(0xFF1A1B1D), Offset(0f, 182f), Size(1200f, 58f))
                glints(Triple(886f, 187f, 28f), Triple(891f, 193f, 18f), Triple(883f, 200f, 26f), Triple(894f, 207f, 20f), Triple(887f, 215f, 30f))
                ridge(Ridges.Foothill, 0xFF0C0D0E, 0xFF121315)
            }
            Place.Stars -> {
                stars()
                drawPath(path("M745 100 845 144 955 112 1040 128 1150 98"), Color.White.copy(alpha = 0.3f), style = Stroke(1.2f))
                ridge(Ridges.FarRange, 0xFF2C2E31, 0xFF3D3F43)
                ridge(Ridges.NearRange, 0xFF1B1C1E, 0xFF2A2B2E)
                ridge(Ridges.Foothill, 0xFF0E0F10, 0xFF161719)
            }
            Place.Sunrise -> {
                orb(1105f, 160f, 24f)
                withTransform({ translate(t * 30f, -t * 5f) }) {
                    drawPath(
                        path("M922 128q6-7 12 0 6-7 12 0M952 117q5-6 10 0 5-6 10 0M894 118q4-5 8 0 4-5 8 0"),
                        if (Tokens.dark) figure.copy(alpha = 0.6f) else Color(0xFF54575B), style = Stroke(1.8f),
                    )
                }
                hills(0xFFC3C6C9, 0xFFA3A6AA, 0xFF7E8186, 0xFFEFEEEC)
            }
            Place.Day -> {
                orb(1105f, 128f, 18f)
                hills(0xFFD6D8DA, 0xFFBFC2C5, 0xFFA0A3A7, 0xFFF5F5F4)
            }
            Place.Dusk -> {
                stars(Evening)
                orb(1105f, 158f, 22f)
                hills(0xFF64676B, 0xFF45484C, 0xFF292B2E, 0xFF85888B)
            }
            Place.Night -> {
                stars(Evening)
                orb(1105f, 124f, 16f)
                hills(0xFF303236, 0xFF232427, 0xFF141517, 0xFF3B3D41)
            }
        }
    }
}

/** A landscape card with whatever [content] is placed over it. */
@Composable
fun Landscape(place: Place, height: Dp, modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val t by rememberInfiniteTransition(label = "scene").animateFloat(
        0f, 1f, infiniteRepeatable(tween(4200, easing = LinearEasing), RepeatMode.Reverse), label = "drift",
    )
    Box(modifier.fillMaxWidth().height(height).clip(Shape).border(1.dp, Tokens.line, Shape)) {
        Canvas(Modifier.matchParentSize()) {
            drawRect(Brush.verticalGradient(listOf(place.color(place.top), place.color(place.bottom))))
            // Anchored bottom-right and scaled to cover, like the web's `xMaxYMax slice`.
            val s = maxOf(size.width / 1200f, size.height / 240f)
            withTransform({
                translate(size.width - 1200f * s, size.height - 240f * s)
                scale(s, s, Offset.Zero)
            }) { Scene(this, place, t).draw() }
        }
        content()
    }
}

val Place.ink: Color get() = if (!daylight || Tokens.dark) Color.White else Color(0xFF161616)

/** The name of a section or part of the day, written over its landscape. */
@Composable
fun SceneTitle(place: Place, title: String, about: String, modifier: Modifier = Modifier, height: Dp = 116.dp, big: Boolean = true) {
    Landscape(place, height, modifier) {
        Column(Modifier.align(Alignment.CenterStart).padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = Type.title.copy(color = place.ink, fontSize = if (big) 36.sp else 26.sp, lineHeight = if (big) 40.sp else 31.sp))
            Text(about, style = Type.caption.copy(color = place.ink.copy(alpha = 0.85f)), maxLines = 2)
        }
        SideMenuButton(Modifier.align(Alignment.TopEnd).padding(10.dp))
    }
}
