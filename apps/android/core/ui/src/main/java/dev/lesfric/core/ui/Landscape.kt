package dev.lesfric.core.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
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
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** The drawings behind each section, and the skies of the Reflect day page. Same art as the web. */
enum class Place(val top: Long, val bottom: Long, val lightText: Boolean) {
    Mountains(0xFFE3E6EA, 0xFFF8F8F7, false),
    Sea(0xFFD5D9DF, 0xFFF4F4F3, false),
    Village(0xFF868D98, 0xFFD9DADC, true),
    Lake(0xFF17181B, 0xFF3C4047, true),
    Stars(0xFF1C1D21, 0xFF4A4E57, true),
    Sunrise(0xFFB7BDC8, 0xFFF7F7F6, false),
    Day(0xFFE9EBEE, 0xFFFBFBFB, false),
    Dusk(0xFF9DA3AD, 0xFFE4E4E4, true),
    Night(0xFF191A1D, 0xFF3B3E45, true),
}

private fun path(d: String) = PathParser().parsePathString(d).toPath()

private fun DrawScope.shape(d: String, color: Long) = drawPath(path(d), Color(color))

private fun DrawScope.orb(x: Float, y: Float, r: Float, color: Long = 0xFFFFFFFF, glow: Float = 0.9f) {
    drawCircle(
        Brush.radialGradient(listOf(Color.White.copy(alpha = glow), Color.Transparent), Offset(x, y), r * 3.6f),
        r * 3.6f, Offset(x, y),
    )
    drawCircle(Color(color), r, Offset(x, y))
}

private fun DrawScope.stars(twinkle: Float) {
    val at = listOf(560f to 22f, 655f to 90f, 745f to 40f, 845f to 104f, 1040f to 28f, 1150f to 86f, 615f to 128f, 930f to 140f)
    at.forEachIndexed { i, (x, y) ->
        drawCircle(Color.White.copy(alpha = if (i % 2 == 0) twinkle else 1.3f - twinkle), 2.6f, Offset(x, y))
    }
}

private fun DrawScope.hills(a: Long, b: Long, c: Long) {
    shape("M0 138C120 80 220 70 340 116s210 40 330-18 240-70 360-16 130 40 170 18V240H0z", a)
    shape("M0 182c150-58 270-50 400-6s250 26 380-22 290-34 420 16v70H0z", b)
    shape("M0 216c190-40 350-28 520-2s410 22 680-22v48H0z", c)
}

private fun DrawScope.house(x: Float, y: Float, s: Float, light: Float) = withTransform({
    translate(x, y)
    scale(s, s, Offset.Zero)
}) {
    shape("M0 26 30 0l30 26v44H0z", 0xFF2C2F35)
    drawRect(Color.White.copy(alpha = light), Offset(14f, 36f), Size(12f, 13f))
    drawRect(Color.White.copy(alpha = light), Offset(35f, 36f), Size(12f, 13f))
}

private fun DrawScope.tree(x: Float, y: Float, s: Float) = withTransform({
    translate(x, y)
    scale(s, s, Offset.Zero)
}) { shape("M20 0 38 38H29l17 34H24v16h-8V72H-6l17-34H2z", 0xFF3B3F46) }

private fun DrawScope.draw(place: Place, t: Float) {
    val twinkle = 0.35f + t * 0.6f
    when (place) {
        Place.Mountains -> {
            orb(690f, 70f, 34f)
            shape("M520 240 790 70l120 90L1010 40l210 200z", 0xFFCFD3D9)
            shape("M700 240 950 50l300 190z", 0xFFAAB0B9)
            shape("M950 50l-58 44 22-6 16 16 20-18 24 16 18-10z", 0xFFFFFFFF)
            drawLine(Color(0xFF2B2B2B), Offset(950f, 50f), Offset(950f, 8f), 3f)
            shape("M952 9l${38 + t * 5} 12-${38 + t * 5} 13z", 0xFF2B2B2B)
            shape("M0 214c200-52 390-40 600-6s400 20 600-24v56H0z", 0xFF878E99)
        }
        Place.Sea -> {
            orb(930f, 126f, 52f)
            drawRect(Color(0xFFB9BFC8), Offset(0f, 142f), Size(1200f, 98f))
            withTransform({ translate(0f, t * 7f) }) {
                shape("M1052 70v74h-52z", 0xFF2B2B2B)
                shape("M1060 92v52h38z", 0xFF4A4E56)
                shape("M984 152h126l-18 22h-88z", 0xFF2B2B2B)
            }
            withTransform({ translate(t * 60f, 0f) }) {
                shape("M-200 180q75-26 150 0t150 0 150 0 150 0 150 0 150 0 150 0 150 0 150 0 150 0v60H-200z", 0xFF979EAA)
                shape("M-200 210q100-30 200 0t200 0 200 0 200 0 200 0 200 0 200 0 200 0v30H-200z", 0xFF747C89)
            }
        }
        Place.Village -> {
            orb(690f, 120f, 46f, 0xFFF6F6F4)
            shape("M0 176c200-60 380-40 560 6s400-70 640-30v88H0z", 0xFF6D747E)
            tree(800f, 92f, 1f)
            house(862f, 110f, 1.1f, twinkle)
            house(946f, 88f, 1.4f, 1.3f - twinkle)
            house(1048f, 116f, 1f, twinkle)
            tree(1122f, 84f, 1.2f)
            shape("M0 216c260-42 480-20 700-6s330 0 500-26v56H0z", 0xFF3B3F46)
        }
        Place.Lake -> {
            stars(twinkle)
            orb(950f, 72f, 36f, 0xFFF1F1EE, 0.3f)
            shape("M420 160 640 66l160 76 150-60 250 78z", 0xFF2B2E34)
            drawRect(Color(0xFF202227), Offset(0f, 158f), Size(1200f, 82f))
            drawRect(Color(0xFFF1F1EE).copy(alpha = 0.2f + t * 0.4f), Offset(900f, 176f), Size(100f, 5f))
            drawRect(Color(0xFFF1F1EE).copy(alpha = 0.55f - t * 0.3f), Offset(922f, 194f), Size(66f, 5f))
            drawRect(Color(0xFFF1F1EE).copy(alpha = 0.12f + t * 0.25f), Offset(884f, 212f), Size(124f, 5f))
            shape("M0 220c160-36 300-22 430 20H0z", 0xFF121316)
        }
        Place.Stars -> {
            stars(twinkle)
            drawPath(path("M745 40 845 104 955 52 1040 28 1150 86"), Color.White.copy(alpha = 0.28f), style = Stroke(1.5f))
            shape("M0 190c220-70 420-30 620 6s390-54 580-24v68H0z", 0xFF2E3137)
            shape("M0 222c260-40 500-12 720 0s330-6 480-26v44H0z", 0xFF1A1B1F)
        }
        Place.Sunrise -> {
            val x = 1010f
            val y = 176f
            drawCircle(Brush.radialGradient(listOf(Color.White, Color.Transparent), Offset(x, y), 300f), 300f, Offset(x, y))
            for (angle in -84..84 step 21) withTransform({ rotate(angle.toFloat(), Offset(x, y)) }) {
                drawLine(Color.White.copy(alpha = 0.55f + t * 0.45f), Offset(x, y - 92f), Offset(x, y - if (angle % 42 == 0) 134f else 116f), 6f)
            }
            drawCircle(Color.White, 76f, Offset(x, y))
            withTransform({ translate(t * 50f, -t * 10f) }) {
                for (d in listOf("M760 92q12-13 24 0 12-13 24 0", "M822 68q10-11 20 0 10-11 20 0", "M700 62q9-10 18 0 9-10 18 0")) {
                    drawPath(path(d), Color(0xFF5D646F), style = Stroke(3.5f))
                }
            }
            hills(0xFFCFD3D9, 0xFFAEB4BD, 0xFF8A919B)
        }
        Place.Day -> {
            orb(960f, 72f, 46f)
            hills(0xFFD9DCE1, 0xFFBCC1C9, 0xFF9BA2AC)
        }
        Place.Dusk -> {
            stars(twinkle)
            orb(980f, 92f, 50f, 0xFFF8F8F6)
            hills(0xFF858B95, 0xFF5E646D, 0xFF41464E)
        }
        Place.Night -> {
            stars(twinkle)
            orb(980f, 66f, 40f, 0xFFF1F1EE, 0.3f)
            drawCircle(Color(0xFFD9D9D4), 9f, Offset(966f, 58f))
            drawCircle(Color(0xFFD9D9D4), 6f, Offset(996f, 80f))
            hills(0xFF303339, 0xFF23252A, 0xFF17181B)
        }
    }
}

/** A landscape card with whatever [content] is placed over it. */
@Composable
fun Landscape(place: Place, height: Dp, modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val t by rememberInfiniteTransition(label = "scene").animateFloat(
        0f, 1f, infiniteRepeatable(tween(4200, easing = LinearEasing), RepeatMode.Reverse), label = "drift",
    )
    Box(modifier.fillMaxWidth().height(height).clip(Shape)) {
        Canvas(Modifier.matchParentSize()) {
            drawRect(Brush.verticalGradient(listOf(Color(place.top), Color(place.bottom))))
            // Anchored bottom-right and scaled to cover, like the web's `xMaxYMax slice`.
            val s = maxOf(size.width / 1200f, size.height / 240f)
            withTransform({
                translate(size.width - 1200f * s, size.height - 240f * s)
                scale(s, s, Offset.Zero)
            }) { draw(place, t) }
            // A fine instrument grid, and after dark the whole drawing drops to night.
            val step = 28.dp.toPx()
            val grid = Color(0xFF808A9C).copy(alpha = 0.10f)
            var x = size.width
            while (x > size.width * 0.35f) {
                drawLine(grid, Offset(x, 0f), Offset(x, size.height), 1f)
                x -= step
            }
            var y = 0f
            while (y < size.height) {
                drawLine(grid, Offset(size.width * 0.35f, y), Offset(size.width, y), 1f)
                y += step
            }
            if (Tokens.dark) drawRect(Color.Black.copy(alpha = if (place == Place.Lake || place == Place.Stars || place == Place.Night) 0.18f else 0.55f))
        }
        content()
    }
}

val Place.ink: Color get() = if (lightText || Tokens.dark) Color.White else Color(0xFF101216)

/** The name of a section or part of the day, written over its landscape. */
@Composable
fun SceneTitle(place: Place, title: String, about: String, modifier: Modifier = Modifier, height: Dp = 112.dp, big: Boolean = true) {
    Landscape(place, height, modifier) {
        Column(Modifier.align(Alignment.CenterStart).padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(title, style = Type.title.copy(color = place.ink, fontSize = if (big) 30.sp else 23.sp))
            Text(about.uppercase(), style = Type.label.copy(color = place.ink.copy(alpha = 0.72f), fontSize = 10.sp, letterSpacing = 1.4.sp), maxLines = 2)
        }
        SideMenuButton(Modifier.align(Alignment.TopEnd).padding(10.dp))
    }
}
