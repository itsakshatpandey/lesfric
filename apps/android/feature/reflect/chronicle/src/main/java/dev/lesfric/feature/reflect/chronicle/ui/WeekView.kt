package dev.lesfric.feature.reflect.chronicle.ui

import androidx.compose.foundation.ScrollState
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
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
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
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.feature.reflect.chronicle.data.Category
import dev.lesfric.feature.reflect.chronicle.data.ChronicleRepository
import dev.lesfric.feature.reflect.chronicle.data.Entry
import dev.lesfric.feature.reflect.chronicle.domain.clock
import dev.lesfric.feature.reflect.chronicle.domain.dayStart
import dev.lesfric.feature.reflect.chronicle.domain.drawnEnd
import dev.lesfric.feature.reflect.chronicle.domain.duration
import dev.lesfric.feature.reflect.chronicle.domain.gapAt
import dev.lesfric.feature.reflect.chronicle.domain.label
import dev.lesfric.feature.reflect.chronicle.domain.minutesOf
import dev.lesfric.feature.reflect.chronicle.domain.placeDay
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.TextStyle
import java.time.temporal.TemporalAdjusters
import java.util.Locale

private val hourHeight = 56.dp
private val gutter = 40.dp
private const val HOUR_MS = 3_600_000L

/** Seven days side by side, Monday first. Tap a day's heading to open it on its own. */
@Composable
internal fun WeekView(
    repo: ChronicleRepository,
    zone: ZoneId,
    date: String,
    today: String,
    now: Long,
    categories: List<Category>,
    scroll: ScrollState,
    onDate: (String) -> Unit,
    onPickDay: (String) -> Unit,
    onCreate: (Instant, Instant) -> Unit,
    onOpen: (Entry) -> Unit,
) {
    fun mondayOf(d: String) = LocalDate.parse(d).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toString()
    val monday = mondayOf(date)
    val dates = (0L..6L).map { Dates.addDays(monday, it) }
    val week = load(repo, monday) { repo.entries(monday, dates.last()) }
    val days = dates.map { d ->
        val from = dayStart(d, zone).toEpochMilli()
        val to = dayStart(Dates.addDays(d, 1), zone).toEpochMilli()
        Triple(d, from, placeDay(week.data.orEmpty(), from, to, now))
    }
    val total = days.sumOf { day -> day.third.sumOf { it.end - it.start } }

    Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowLeft, "Previous week", { onDate(Dates.addDays(date, -7)) })
        Column(Modifier.weight(1f).clickable { onDate(today) }, horizontalAlignment = Alignment.CenterHorizontally) {
            Text("${Dates.short(monday, today)} – ${Dates.short(dates.last(), today)}", style = Type.heading)
            Text(if (total > 0) "${duration(total)} tracked" else "Nothing tracked", style = Type.label)
        }
        IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowRight, "Next week", {
            if (monday < mondayOf(today)) onDate(minOf(Dates.addDays(date, 7), today))
        })
    }
    week.error?.let { ErrorNote(it, Modifier.padding(20.dp)) }

    Row(Modifier.fillMaxWidth().padding(start = gutter, end = 6.dp)) {
        days.forEach { (d, _, placed) ->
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
                val sum = placed.sumOf { it.end - it.start }
                Text(if (sum > 0) duration(sum).substringBefore(' ') else "·", style = Type.label.copy(color = ink.copy(alpha = 0.7f), fontSize = 10.sp), maxLines = 1)
            }
        }
    }

    val hourPx = with(LocalDensity.current) { hourHeight.toPx() }
    LaunchedEffect(monday) {
        val hour = if (today in dates) minutesOf(Instant.ofEpochMilli(now), zone) / 60 - 3 else 7
        scroll.scrollTo((hour.coerceAtLeast(0) * hourPx).toInt())
    }
    val create by rememberUpdatedState(onCreate)

    Box(Modifier.fillMaxSize().verticalScroll(scroll)) {
        BoxWithConstraints(
            Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 40.dp, end = 6.dp).height(hourHeight * 24)
                .drawBehind {
                    val left = gutter.toPx()
                    for (i in 0..24) drawLine(Tokens.line, Offset(left, i * hourPx), Offset(size.width, i * hourPx))
                    for (i in 1..6) {
                        val x = left + (size.width - left) * i / 7
                        drawLine(Tokens.line, Offset(x, 0f), Offset(x, size.height))
                    }
                }
                .pointerInput(monday, zone, week.data) {
                    detectTapGestures { at ->
                        val left = gutter.toPx()
                        if (at.x < left) return@detectTapGestures
                        val index = ((at.x - left) / ((size.width - left) / 7)).toInt().coerceIn(0, 6)
                        // A tap between two entries fills the whole gap.
                        val tapped = dayStart(dates[index], zone).toEpochMilli() + (at.y / hourPx * HOUR_MS).toLong()
                        val gap = gapAt(days[index].third.map { it.entry }, tapped, System.currentTimeMillis())
                        if (gap != null) {
                            create(Instant.ofEpochMilli(gap.first), Instant.ofEpochMilli(gap.second))
                            return@detectTapGestures
                        }
                        val quarter = (at.y / (hourPx / 4)).toLong()
                        val start = dayStart(dates[index], zone).toEpochMilli() + quarter * 15 * 60_000
                        if (start < System.currentTimeMillis()) create(Instant.ofEpochMilli(start), Instant.ofEpochMilli(start + HOUR_MS))
                    }
                },
        ) {
            for (i in 0 until 24) {
                Text(
                    clock(i * 60),
                    style = Type.label.copy(color = Tokens.text3, fontSize = 10.sp),
                    modifier = Modifier.offset(x = 6.dp, y = hourHeight * i - 8.dp),
                )
            }
            val column = (maxWidth - gutter) / 7
            days.forEachIndexed { index, (d, from, placed) ->
                placed.forEach { block ->
                    val top = hourHeight * ((block.start - from).toFloat() / HOUR_MS)
                    val drawn = drawnEnd(block, placed, (HOUR_MS * (18.dp / hourHeight)).toLong())
                    val height = (hourHeight * ((drawn - block.start).toFloat() / HOUR_MS)).coerceAtLeast(7.dp)
                    val width = column / block.cols
                    val color = categories.firstOrNull { it.id == block.entry.categoryId }?.let { categoryColors[it.color] } ?: noCategory
                    Row(
                        Modifier.offset(x = gutter + column * index + width * block.col, y = top).width(width).height(height)
                            .padding(1.dp)
                            .clip(RoundedCornerShape(9.dp))
                            .background(if (block.entry.end == null) Tokens.signal else lerp(Tokens.surface, color, 0.2f))
                            .clickable { onOpen(block.entry) }
                            .semantics { contentDescription = "Entry ${block.entry.label()}" },
                    ) {
                        Box(Modifier.width(3.dp).height(height).background(color))
                        Text(
                            block.entry.label(),
                            style = Type.label.copy(fontSize = 9.5.sp, lineHeight = 12.sp, color = if (block.entry.end == null) Tokens.onSignal else Tokens.text),
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(horizontal = 2.dp, vertical = if (height < 28.dp) 1.dp else 4.dp),
                        )
                    }
                }
                if (d == today) {
                    Box(
                        Modifier.offset(x = gutter + column * index, y = hourHeight * ((now - from).toFloat() / HOUR_MS) - 4.dp)
                            .size(8.dp).background(Tokens.danger, CircleShape),
                    )
                }
            }
        }
    }
}
