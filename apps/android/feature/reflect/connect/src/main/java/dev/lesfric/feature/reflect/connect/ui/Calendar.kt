package dev.lesfric.feature.reflect.connect.ui

import dev.lesfric.core.ui.unsaved
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card
import dev.lesfric.feature.reflect.connect.data.Interaction
import dev.lesfric.feature.reflect.connect.domain.clock
import dev.lesfric.feature.reflect.connect.domain.dayStart
import dev.lesfric.feature.reflect.connect.domain.duration
import dev.lesfric.feature.reflect.connect.domain.minutesOf
import dev.lesfric.feature.reflect.connect.domain.nameList
import dev.lesfric.feature.reflect.connect.domain.placeDay
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.TextStyle
import java.util.Locale

private val hourHeight = 64.dp
private const val HOUR_MS = 3_600_000L

/**
 * Interactions on a timeline: one day, or seven side by side. The ones without times sit
 * in a strip above the hours, like all-day events in a calendar.
 */
@Composable
internal fun Calendar(
    dates: List<String>,
    today: String,
    zone: ZoneId,
    items: List<Interaction>,
    namesOf: (List<String>) -> List<String>,
    now: Long,
    onOpen: (Interaction) -> Unit,
    onCreate: (Instant) -> Unit,
    onCreateAllDay: (String) -> Unit,
    onPickDay: (String) -> Unit,
) {
    val week = dates.size > 1
    val gutter = if (week) 40.dp else 52.dp

    if (week) {
        Row(Modifier.fillMaxWidth().padding(start = gutter, end = 6.dp)) {
            dates.forEach { d ->
                val on = d == today
                val ink = if (on) Tokens.onSignal else if (d > today) Tokens.text3 else Tokens.text
                Column(
                    Modifier.weight(1f).padding(horizontal = 1.dp)
                        .background(if (on) Tokens.signal else Tokens.bg, RoundedCornerShape(18.dp))
                        .clip(RoundedCornerShape(18.dp))
                        .clickable(enabled = d <= today) { onPickDay(d) }
                        .semantics { contentDescription = "Open $d" }
                        .padding(vertical = 8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(LocalDate.parse(d).dayOfWeek.getDisplayName(TextStyle.SHORT, Locale.US), style = Type.label.copy(color = ink.copy(alpha = 0.7f), fontSize = 10.5.sp))
                    Text(d.takeLast(2).trimStart('0'), style = Type.heading.copy(color = ink))
                }
            }
        }
    }

    // All-day strip. Tapping an empty part of it records one for that day.
    Row(Modifier.fillMaxWidth().padding(top = 6.dp, end = if (week) 6.dp else 16.dp)) {
        Box(Modifier.width(gutter).heightIn(min = 40.dp), contentAlignment = Alignment.Center) {
            Text(if (week) "here\n& there" else "here & there", style = Type.label.copy(color = Tokens.text3, fontSize = 10.sp, lineHeight = 12.sp))
        }
        dates.forEach { d ->
            Column(
                Modifier.weight(1f).padding(horizontal = 1.dp).heightIn(min = 40.dp)
                    .background(Tokens.surface.copy(alpha = 0.6f), RoundedCornerShape(12.dp))
                    .clip(RoundedCornerShape(12.dp))
                    .clickable(enabled = d <= today) { onCreateAllDay(d) }
                    .semantics { contentDescription = "Here and there on $d" }
                    .padding(2.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                items.filter { it.allDay && it.date == d }.forEach { item ->
                    val name = nameList(namesOf(item.personIds))
                    Text(
                        name,
                        style = Type.label.copy(color = Tokens.onSignal, fontSize = if (week) 9.5.sp else 12.5.sp),
                        maxLines = 1, overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.fillMaxWidth().unsaved(item.id, Tokens.onSignal).clip(RoundedCornerShape(10.dp))
                            .background(Tokens.signal)
                            .clickable { onOpen(item) }
                            .semantics { contentDescription = "Interaction with $name" }
                            .padding(horizontal = if (week) 3.dp else 10.dp, vertical = if (week) 4.dp else 8.dp),
                    )
                }
            }
        }
    }

    val scroll = rememberScrollState()
    val hourPx = with(LocalDensity.current) { hourHeight.toPx() }
    LaunchedEffect(dates.first(), dates.size) {
        val hour = if (today in dates) minutesOf(Instant.ofEpochMilli(now), zone) / 60 - 3 else 7
        scroll.scrollTo((hour.coerceAtLeast(0) * hourPx).toInt())
    }
    val create by rememberUpdatedState(onCreate)

    Box(Modifier.fillMaxSize().verticalScroll(scroll)) {
        BoxWithConstraints(
            Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 40.dp, end = if (week) 6.dp else 16.dp).height(hourHeight * 24)
                .drawBehind {
                    val left = gutter.toPx()
                    for (i in 0..24) drawLine(Tokens.line, Offset(left, i * hourPx), Offset(size.width, i * hourPx))
                    for (i in 1 until dates.size) {
                        val x = left + (size.width - left) * i / dates.size
                        drawLine(Tokens.line, Offset(x, 0f), Offset(x, size.height))
                    }
                }
                .pointerInput(dates, zone) {
                    detectTapGestures { at ->
                        val left = gutter.toPx()
                        if (at.x < left) return@detectTapGestures
                        val index = ((at.x - left) / ((size.width - left) / dates.size)).toInt().coerceIn(0, dates.lastIndex)
                        // Snapped to the quarter hour that was tapped.
                        val quarter = (at.y / (hourPx / 4)).toLong()
                        val start = dayStart(dates[index], zone).toEpochMilli() + quarter * 15 * 60_000
                        if (start < System.currentTimeMillis()) create(Instant.ofEpochMilli(start))
                    }
                },
        ) {
            for (i in 0 until 24) {
                Text(
                    clock(i * 60),
                    style = Type.label.copy(color = Tokens.text3, fontSize = if (week) 10.sp else 12.5.sp),
                    modifier = Modifier.offset(x = if (week) 6.dp else 12.dp, y = hourHeight * i - 8.dp),
                )
            }
            val column = (maxWidth - gutter) / dates.size
            dates.forEachIndexed { index, d ->
                val from = dayStart(d, zone).toEpochMilli()
                val to = dayStart(LocalDate.parse(d).plusDays(1).toString(), zone).toEpochMilli()
                placeDay(items, from, to, now).forEach { block ->
                    val top = hourHeight * ((block.start - from).toFloat() / HOUR_MS)
                    val height = (hourHeight * ((block.end - block.start).toFloat() / HOUR_MS)).coerceAtLeast(22.dp)
                    val width = column / block.cols
                    val name = nameList(namesOf(block.item.personIds))
                    // Time entries with people on them are filled in, standalone interactions are white.
                    val entry = block.item.kind == "entry"
                    val ink = if (entry) Tokens.onSignal else Tokens.text
                    Column(
                        Modifier.offset(x = gutter + column * index + width * block.col, y = top).width(width).height(height)
                            .padding(horizontal = if (week) 1.dp else 2.dp, vertical = 1.dp)
                            .unsaved(block.item.id, ink)
                            .card(if (entry) Tokens.signal else Tokens.surface, RoundedCornerShape(12.dp))
                            .clip(RoundedCornerShape(12.dp))
                            .clickable { onOpen(block.item) }
                            .semantics { contentDescription = "Interaction with $name" }
                            .padding(horizontal = if (week) 3.dp else 10.dp, vertical = if (height < 40.dp) 1.dp else 6.dp),
                    ) {
                        Text(
                            name,
                            style = Type.bodySmall.copy(color = ink, fontWeight = Type.heading.fontWeight, fontSize = if (week) 9.5.sp else 13.sp, lineHeight = if (week) 12.sp else 18.sp),
                            maxLines = if (week) 3 else 1, overflow = TextOverflow.Ellipsis,
                        )
                        if (!week && height >= 48.dp) {
                            Text(
                                listOfNotNull(duration(block.end - block.start), block.item.summary ?: block.item.timeEntry?.label).joinToString(" · "),
                                style = Type.label.copy(color = ink.copy(alpha = 0.65f)),
                                maxLines = 1, overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
                if (d == today && now in from until to) {
                    Box(
                        Modifier.offset(x = gutter + column * index, y = hourHeight * ((now - from).toFloat() / HOUR_MS) - 4.dp)
                            .size(8.dp).background(Tokens.danger, CircleShape),
                    )
                }
            }
        }
    }
}
