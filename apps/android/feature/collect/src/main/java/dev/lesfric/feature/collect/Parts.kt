package dev.lesfric.feature.collect

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Ring
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val clockFormat = DateTimeFormatter.ofPattern("HH:mm")

internal fun clock(ts: Long): String = clockFormat.format(Instant.ofEpochMilli(ts).atZone(ZoneId.systemDefault()))

internal fun span(seconds: Long) = if (seconds < 60) "${seconds}s" else length(seconds)

/** The running stretch, counting up second by second, with what has pulled you away from it. */
@Composable
internal fun LiveCard(live: Live?, device: String? = null) {
    val ink = Tokens.onSignal
    val soft = ink.copy(alpha = 0.65f)
    Column(
        Modifier.fillMaxWidth().background(Tokens.signal, RoundedCornerShape(28.dp)).padding(22.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        if (live == null) {
            Text("LIVE TIMER", style = Type.label.copy(color = soft, letterSpacing = 2.sp))
            Text("Nothing running", style = Type.heading.copy(color = ink, fontSize = 21.sp))
            Text("It starts when a device reports what you are doing.", style = Type.bodySmall.copy(color = soft))
            return@Column
        }
        var now by remember(live.since) { mutableLongStateOf(System.currentTimeMillis()) }
        LaunchedEffect(live.since) {
            while (true) {
                now = System.currentTimeMillis()
                delay(1000)
            }
        }
        val seconds = ((now - live.since) / 1000).coerceAtLeast(0)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("●  NOW" + (device?.let { " · ${it.uppercase()}" } ?: ""), style = Type.label.copy(color = soft, letterSpacing = 2.sp))
                Text(live.label, style = Type.heading.copy(color = ink, fontSize = 21.sp), maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(
                    "%d:%02d:%02d".format(seconds / 3600, seconds / 60 % 60, seconds % 60),
                    style = Type.title.copy(color = ink, fontSize = 40.sp, fontFeatureSettings = "tnum"),
                )
                Text(
                    "since ${clock(live.since)}" + (live.pending?.let { " · may be switching to $it" } ?: ""),
                    style = Type.bodySmall.copy(color = soft),
                )
            }
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Ring(live.focus / 100f, size = 92.dp)
                Text("FOCUS", style = Type.label.copy(color = soft, letterSpacing = 2.sp))
            }
        }
        val lost = live.distractedSeconds
        Text(
            if (lost > 0) "Distracted for ${span(lost)}" else "Not distracted so far",
            style = Type.body.copy(color = ink, fontWeight = FontWeight.SemiBold),
            modifier = Modifier.padding(top = 8.dp),
        )
        live.by.filter { it.counted }.forEach { item ->
            Row(Modifier.fillMaxWidth()) {
                Text(item.label, style = Type.bodySmall.copy(color = soft), modifier = Modifier.weight(1f))
                Text(span(item.seconds), style = Type.bodySmall.copy(color = ink, fontWeight = FontWeight.SemiBold))
            }
        }
    }
}

@Composable
internal fun Stats(day: Day) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf(
            "Tracked" to length(day.trackedSeconds),
            "Distracted" to length(day.distractedSeconds),
            "Focus" to (day.focus?.let { "$it%" } ?: "–"),
        ).forEach { (name, value) ->
            Column(Modifier.weight(1f).card().padding(14.dp)) {
                Label(name)
                Text(value, style = Type.heading.copy(fontSize = 20.sp), maxLines = 1)
            }
        }
    }
}

/** A share-of-the-most bar that grows into place. */
@Composable
private fun Bar(share: Float) {
    var target by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(share) { target = share }
    val shown by animateFloatAsState(target, tween(700, easing = FastOutSlowInEasing), label = "bar")
    Box(Modifier.fillMaxWidth().height(7.dp).background(Tokens.raised, Pill)) {
        Box(Modifier.fillMaxWidth(shown.coerceAtLeast(0.03f)).fillMaxHeight().background(Tokens.signal, Pill))
    }
}

@Composable
internal fun DistractionsCard(day: Day, modifier: Modifier = Modifier) {
    Column(Modifier.fillMaxWidth().card().then(modifier).padding(18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row {
            Text("Distractions", style = Type.heading.copy(fontSize = 18.sp), modifier = Modifier.weight(1f))
            Text(length(day.distractedSeconds), style = Type.heading.copy(fontSize = 18.sp))
        }
        if (day.distractions.isEmpty()) Text("None so far today. Keep it that way.", style = Type.bodySmall)
        val most = day.distractions.firstOrNull()?.seconds?.coerceAtLeast(1) ?: 1
        day.distractions.forEach { item ->
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(Modifier.size(42.dp).background(Tokens.raised, RoundedCornerShape(14.dp)), contentAlignment = Alignment.Center) {
                    Text(item.label.take(1).uppercase(), style = Type.heading)
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(item.label, style = Type.body.copy(fontWeight = FontWeight.SemiBold), maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                        Text(if (item.visits == 1) "1 visit" else "${item.visits} visits", style = Type.label, modifier = Modifier.weight(1f))
                        Text(span(item.seconds), style = Type.body.copy(fontWeight = FontWeight.SemiBold))
                    }
                    Bar(item.seconds.toFloat() / most)
                }
            }
        }
    }
}
