package dev.lesfric.feature.collect

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Segmented
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card
import java.time.LocalDate
import java.time.ZoneId

/** [Open] waits for a choice, [Chosen] is an entry, [Seen] is only what was tracked. */
enum class BlockKind { Open, Chosen, Seen, Short }

data class CalendarBlock(
    val start: Long,
    val end: Long,
    val label: String,
    val kind: BlockKind,
    val onClick: () -> Unit = {},
)

data class Lane(val name: String, val blocks: List<CalendarBlock>)

/** Puts blocks that overlap in time side by side: each takes the first column that is free by then. */
internal fun columns(blocks: List<CalendarBlock>): Pair<List<Pair<CalendarBlock, Int>>, Int> {
    val ends = mutableListOf<Long>()
    val placed = blocks.sortedBy { it.start }.map { block ->
        var column = ends.indexOfFirst { it <= block.start }
        val until = block.end
        if (column < 0) {
            column = ends.size
            ends += until
        } else ends[column] = until
        block to column
    }
    return placed to maxOf(1, ends.size)
}

/** Tall enough that a five-minute block can still be read and tapped. */
private val hourHeight = 144.dp
private val hoursWidth = 40.dp
/** Narrower than this a label can't be read, so further lanes are scrolled to. */
private val laneWidth = 76.dp
private val tileHeight = 16.dp

/** A day as a calendar: a lane for each device, or all of them on one with overlaps kept. */
@Composable
fun DayCalendar(date: LocalDate, lanes: List<Lane>) {
    val all = lanes.flatMap { lane -> lane.blocks.map { lane.name to it } }
    if (all.isEmpty()) return
    var view by rememberSaveable { mutableStateOf("by device") }
    var picked by remember(date) { mutableStateOf<Pair<String, CalendarBlock>?>(null) }
    val midnight = date.atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()
    /** Minutes from the start of this day, so a stretch past midnight stays at the edge. */
    fun minute(at: Long) = ((at - midnight) / 60_000f).coerceIn(0f, 24 * 60f)
    val from = (all.minOf { minute(it.second.start) } / 60).toInt()
    val to = maxOf(from + 1, kotlin.math.ceil(all.maxOf { minute(it.second.end) } / 60.0).toInt())
    val height = hourHeight * (to - from)
    fun at(time: Long): Dp = hourHeight * (minute(time) / 60 - from)

    Column(Modifier.fillMaxWidth().card().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Segmented(listOf("by device", "merged"), view, { view = it })
        BoxWithConstraints {
            val room = maxWidth - hoursWidth
            val merged = view == "merged"
            val shown = if (merged) listOf(Lane("All devices", all.map { it.second })) else lanes
            // Few lanes share the width; more than fit are scrolled to.
            val width = maxOf(laneWidth, room / shown.size)
            val owner = all.associate { it.second to it.first }
            Row {
                Column(Modifier.width(hoursWidth)) {
                    Label(" ")
                    Box(Modifier.height(height)) {
                        (from until to).forEach {
                            Text("%02d:00".format(it), style = Type.label, modifier = Modifier.offset(y = hourHeight * (it - from)))
                        }
                    }
                }
                Row(Modifier.horizontalScroll(rememberScrollState())) {
                    shown.forEach { lane ->
                        val (placed, count) = columns(lane.blocks)
                        Column(Modifier.width(width).padding(horizontal = 3.dp)) {
                            Text(lane.name, style = Type.label, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Box(Modifier.fillMaxWidth().height(height)) {
                                val share = (width - 6.dp) / count
                                placed.forEach { (block, column) ->
                                    // A short block is drawn taller than it is, but never into the next one.
                                    val next = placed.filter { it.second == column && it.first.start >= block.end }.minOfOrNull { it.first.start }
                                    var tall = maxOf(tileHeight, at(block.end) - at(block.start))
                                    if (next != null) tall = minOf(tall, at(next) - at(block.start))
                                    CalendarTile(
                                        block,
                                        Modifier
                                            .offset(x = share * column, y = at(block.start))
                                            .width(share - 2.dp)
                                            .height(maxOf(2.dp, tall - 1.dp)),
                                        named = tall >= 11.dp,
                                    ) {
                                        picked = (owner[block] ?: lane.name) to block
                                        block.onClick()
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        picked?.let { (lane, block) ->
            Text("${block.label} · ${clock(block.start)} – ${clock(block.end)} · $lane", style = Type.bodySmall)
        }
    }
}

@Composable
private fun CalendarTile(block: CalendarBlock, modifier: Modifier, named: Boolean, onClick: () -> Unit) {
    val shape = RoundedCornerShape(8.dp)
    val (fill, ink, edge) = when (block.kind) {
        BlockKind.Chosen -> Triple(Tokens.signal, Tokens.onSignal, Color.Transparent)
        BlockKind.Open -> Triple(Tokens.surface, Tokens.text, Tokens.signal)
        BlockKind.Seen -> Triple(Tokens.raised, Tokens.text, Color.Transparent)
        BlockKind.Short -> Triple(Color.Transparent, Tokens.text3, Tokens.lineStrong)
    }
    Box(modifier.background(fill, shape).border(1.dp, edge, shape).clickable(onClick = onClick).padding(horizontal = 4.dp)) {
        if (named) Text(block.label, style = Type.label.copy(color = ink, fontSize = 11.sp), overflow = TextOverflow.Ellipsis)
    }
}
