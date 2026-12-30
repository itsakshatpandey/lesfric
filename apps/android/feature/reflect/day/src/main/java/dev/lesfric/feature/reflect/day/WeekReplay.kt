package dev.lesfric.feature.reflect.day

import androidx.compose.animation.core.animateIntAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import kotlinx.coroutines.delay
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.abs
import kotlin.math.min
import kotlin.math.roundToInt

private val weekdays = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
private const val DAY_MS = 1100L

/** The week played back on the same graph it was planned on, a day at a time. */
@Composable
internal fun WeekReplay(repo: DayRepository, week: WeekReview, today: String, thisWeek: String) {
    val days = week.day
    var day by remember(week.week) { mutableIntStateOf(0) }
    var playing by remember(week.week) { mutableStateOf(true) }
    var tapped by remember(week.week) { mutableStateOf<String?>(null) }
    var added by remember(week.week) { mutableStateOf(setOf<String>()) }
    LaunchedEffect(playing, day, days) {
        if (!playing) return@LaunchedEffect
        if (day >= days) {
            playing = false
            return@LaunchedEffect
        }
        delay(if (day == 0) 700 else DAY_MS)
        day++
    }
    val picked = picksOf(week).map { it.id }.toSet()
    // The trees anything happened in, and the people seen or picked.
    val live = remember(week) {
        val byId = week.goals.associateBy { it.id }
        fun rootOf(g: WeekChoice): String = g.parentId?.let(byId::get)?.let(::rootOf) ?: g.id
        val roots = week.goals.filter { it.focusedMinutes > 0 || it.id in picked || it.categoryId in picked }.map(::rootOf).toSet()
        week.goals.filter { rootOf(it) in roots }.map { it.id }.toSet()
    }
    val circle = remember(week) {
        week.people.filter { it.seen || it.id in picked }
            .sortedWith(compareByDescending<WeekPerson> { it.id in picked }.thenByDescending { it.minutes })
            .take(14).map { it.id }.toSet()
    }
    val now = remember(week, day) { asOf(week, day) }
    val goals = remember(now, live) { now.goals.filter { it.id in live } }
    val people = remember(now, circle) { now.people.filter { it.id in circle } }

    val total = now.total
    val share by animateIntAsState(percent(total.countedMinutes, total.targetMinutes), tween(700), label = "share")
    val counted by animateIntAsState(total.countedMinutes, tween(700), label = "counted")
    Column(Modifier.padding(horizontal = 6.dp)) {
        if (total.targetMinutes > 0) Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("$share%", style = Type.title.copy(fontSize = 48.sp, lineHeight = 52.sp))
            Text("${hoursText(counted)} of ${hoursText(total.targetMinutes)}", style = Type.bodySmall, modifier = Modifier.padding(bottom = 8.dp))
        }
        if (total.unplannedMinutes > 0) Text("${hoursText(total.unplannedMinutes)} unplanned", style = Type.bodySmall)
    }
    if (goals.isEmpty() && people.isEmpty()) {
        Text("Nothing was planned or tracked this week.", style = Type.bodySmall)
    } else {
        WeekGraph(
            now, goals, people, tapped, height = 400, past = true,
            onGoal = { tapped = it.id },
            onPerson = { tapped = it.id },
        )
    }
    // Something that happened without being planned can be planned for this week.
    val goal = week.goals.firstOrNull { it.id == tapped }
    val person = week.people.firstOrNull { it.id == tapped }
    val id = goal?.id ?: person?.id
    if (id != null && id !in picked && (goal != null && goal.focusedMinutes > 0 || person?.seen == true)) {
        Column(Modifier.fillMaxWidth().card().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(goal?.name ?: person?.name.orEmpty(), style = Type.heading)
            Text(goal?.let { "${hoursText(it.focusedMinutes)} unplanned" } ?: "not picked", style = Type.bodySmall)
            if (id in added) Text("Added to this week", style = Type.bodySmall)
            else LButton("Plan it this week", {
                val minutes = goal?.let { max(30, (it.focusedMinutes / 30.0).roundToInt() * 30) } ?: 0
                repo.setTargetSoon(
                    thisWeek,
                    WeekTarget(if (goal != null) "goal" else "person", id, goal?.name ?: person!!.name, minutes, minutes, trackedMinutes = 0, focusedMinutes = 0),
                )
                added = added + id
            }, variant = Variant.Primary)
        }
    }

    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(Night.ground).padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        val story = if (day > 0) dayStory(week, day) else null
        if (story == null) Text("Monday morning", style = Type.body.copy(color = Night.ink))
        else {
            val did = if (story.goals.isEmpty() && story.people.isEmpty()) "nothing on your goals"
            else story.goals.take(3).joinToString { "${it.first} ${hoursText(it.second)}" }
            Text("${weekdays[day - 1]}  $did", style = Type.body.copy(color = Night.ink))
            if (story.people.isNotEmpty()) Text(
                "with ${story.people.take(3).joinToString()}" + if (story.people.size > 3) " and ${story.people.size - 3} more" else "",
                style = Type.bodySmall.copy(color = Night.dim),
            )
        }
        val most = max(60, week.days.maxOfOrNull { it.planned + it.unplanned } ?: 0)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.Bottom) {
            Box(
                Modifier.size(40.dp).clip(Pill).background(Night.card2).clickable {
                    if (!playing && day >= days) day = 0
                    playing = !playing
                }.semantics { contentDescription = if (playing) "Pause" else "Play the week" },
                contentAlignment = Alignment.Center,
            ) { Text(if (playing) "❚❚" else "▶", style = Type.body.copy(color = Night.ink)) }
            week.days.forEachIndexed { i, d ->
                Column(
                    Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).background(if (i + 1 == day) Night.card2 else Color.Transparent)
                        .clickable(enabled = i < days) {
                            playing = false
                            day = i + 1
                        }.padding(vertical = 6.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    val gone = i < day
                    Column(Modifier.height(36.dp).width(10.dp), verticalArrangement = Arrangement.Bottom) {
                        Box(Modifier.width(10.dp).height((36f * d.unplanned / most).dp).background(Night.off.copy(alpha = if (gone) 1f else 0.3f)))
                        Box(Modifier.width(10.dp).height((36f * d.planned / most).dp).background(Night.done.copy(alpha = if (gone) 1f else 0.3f)))
                    }
                    Text(weekdays[i], style = Type.label.copy(color = if (i < days) Night.ink else Night.dim.copy(alpha = 0.4f), fontSize = 11.sp))
                }
            }
        }
    }
}

/** Each target of a week against what happened, judged by what was first set. */
@Composable
internal fun TargetResults(repo: DayRepository, week: WeekReview, dayOf: (String) -> String) {
    val timed = week.targets.filter { it.kind != "person" }
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text("Targets", style = Type.heading)
        if (timed.isEmpty()) Text("No targets were set this week.", style = Type.bodySmall)
        val planned = planDay(week.targets, dayOf)
        timed.forEach { t -> androidx.compose.runtime.key(t.id) { Result(repo, week.week, t, dayOf, planned) } }
    }
}

@Composable
private fun Result(repo: DayRepository, week: String, t: WeekTarget, dayOf: (String) -> String, planned: String?) {
    var open by remember { mutableStateOf(false) }
    val longest = maxOf(1, t.firstMinutes, t.minutes, t.focusedMinutes).toFloat()
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Column(Modifier.clickable { open = !open }, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Text((if (t.main) "♛ " else "") + t.name, style = Type.body, modifier = Modifier.weight(1f))
                Text(if (t.dropped) "dropped" else "${percent(t.focusedMinutes, t.firstMinutes)}%", style = Type.body.copy(fontWeight = FontWeight.SemiBold))
                Text(if (open) "▴" else "▾", style = Type.bodySmall)
            }
            val since = t.changes.firstOrNull()?.let { dayOf(it.at) }
            Label("${hoursText(t.focusedMinutes)} of ${hoursText(t.firstMinutes)}" + if (since != null && since != planned) " · added $since" else "")
            val track = Tokens.raised
            val set = Tokens.lineStrong
            val done = Tokens.signal
            Canvas(Modifier.fillMaxWidth().height(10.dp)) {
                val mid = size.height / 2
                fun line(share: Float, color: Color, thick: Float) {
                    if (share > 0f) drawLine(color, Offset(thick / 2, mid), Offset(max(thick / 2, size.width * share - thick / 2), mid), thick, StrokeCap.Round)
                }
                line(1f, track, size.height * 0.6f)
                line(t.minutes / longest, set, size.height * 0.6f)
                line(t.focusedMinutes / longest, done, size.height * 0.6f)
                val first = (size.width * t.firstMinutes / longest).coerceAtMost(size.width - 2f)
                drawLine(done, Offset(first, 0f), Offset(first, size.height), 4f)
            }
        }
        if (open) {
            Label("${hoursText(t.focusedMinutes)} focused out of ${hoursText(t.trackedMinutes)} tracked")
            changeLines(t, dayOf).forEach { Label(it) }
        }
        if (!t.dropped) Lines(repo, week, t)
        else t.lines.forEach { Text((if (it.done) "☑ " else "☐ ") + it.text, style = Type.bodySmall) }
    }
}

/** 'Calm, Anxious ×2' */
private fun tally(names: List<String>) = names.groupingBy { it }.eachCount().entries.joinToString { (name, n) -> if (n > 1) "$name ×$n" else name }

/** Who was picked and seen, who was missed, and what was felt after seeing each. */
@Composable
internal fun PeopleResults(repo: DayRepository, week: WeekReview, feelings: Map<String, List<String>>) {
    val picks = week.targets.filter { it.kind == "person" && !it.dropped }
    val picked = picks.map { it.id }.toSet()
    val others = week.people.filter { it.seen && it.id !in picked }
    if (picks.isEmpty() && others.isEmpty()) return
    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("People", style = Type.heading)
        Text(
            "${hoursText(week.peopleTime.minutes)} with people" + (week.peopleTime.usualMinutes?.let { " · usually ${hoursText(it)}" } ?: ""),
            style = Type.bodySmall,
        )
        (picks.map { Triple(it.id, it.name, it) } + others.map { Triple(it.id, it.name, null) }).forEach { (id, name, target) ->
            val seen = week.people.firstOrNull { it.id == id }?.seen == true
            Column {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(name, style = Type.body, modifier = Modifier.weight(1f))
                    Label(if (!seen) "missed" else if (target != null) "seen" else "seen, not picked")
                }
                feelings[id]?.let { Label("Felt: ${tally(it)}") }
                target?.let { Lines(repo, week.week, it) }
            }
        }
    }
}

private const val COL = 120f
/** Room on the left for what the heights mean. */
private const val LEFT = 62f
private const val WIDE = LEFT + COL * 7
private const val TONE = 36f
private const val MIDDLE = 4 * TONE + 62
private const val PEOPLE_Y = MIDDLE + 4 * TONE + 92

/** A feeling on one day, as high as its tone. */
private class Bubble(val type: FeelingType, val day: Int, val felt: List<Feeling>, val x: Float, val y: Float, val r: Float) {
    val personIds = felt.flatMap { it.personIds }.toSet()
}

/** A bubble for each feeling on each day, moved aside where two would touch. */
private fun bubblesOf(feelings: List<Feeling>, types: Map<String, FeelingType>, dayOf: (String) -> Int): List<Bubble> {
    val groups = feelings.filter { it.feelingTypeId in types && dayOf(it.at) in 0..6 }
        .groupBy { dayOf(it.at) to it.feelingTypeId }.entries.sortedByDescending { it.value.size }
    val placed = mutableListOf<Bubble>()
    for ((key, felt) in groups) {
        val type = types.getValue(key.second)
        val r = 13f + min(4, felt.size - 1) * 4
        val middle = LEFT + (key.first + 0.5f) * COL
        val level = MIDDLE - type.tone * TONE
        // Far enough aside, or far enough up or down for the words under each to be read.
        val spot = listOf(0, 30, -30).flatMap { dx -> listOf(0, 48, -48, 96, -96).map { dy -> Offset(middle + dx, level + dy) } }
            .firstOrNull { at -> placed.all { abs(it.x - at.x) > 56 || abs(it.y - at.y) > it.r + r + 32 } } ?: Offset(middle, level)
        placed += Bubble(type, key.first, felt, spot.x, spot.y, r)
    }
    return placed
}

private fun hex(color: String) = runCatching { Color(android.graphics.Color.parseColor(color)) }.getOrDefault(Color(0xFF8B929C))

private fun across(a: Offset, b: Offset, bow: Float = 0f) = Path().apply {
    val mid = (a.x + b.x) / 2
    moveTo(a.x, a.y)
    cubicTo(mid, a.y + bow, mid, b.y + bow, b.x, b.y)
}

/** Who a bubble's feelings were tagged with, short enough to sit under it. */
private fun withWhom(ids: Set<String>, people: Map<String, String>): String {
    val names = ids.mapNotNull(people::get)
    if (names.isEmpty()) return ""
    val more = if (names.size > 2) " +${names.size - 2}" else ""
    return "with ${names.take(2).joinToString { initials(it) }}$more"
}

/**
 * The week's feelings: the higher a circle, the better it felt. Lines are drawn only for what is
 * being followed: one feeling from day to day, or one person to what was tagged with them.
 */
@Composable
internal fun FeelingGraph(feelings: List<Feeling>, types: Map<String, FeelingType>, people: Map<String, String>, dayOf: (String) -> Int) {
    var open by remember(feelings) { mutableStateOf<Pair<Int, String>?>(null) }
    var follow by remember(feelings) { mutableStateOf<String?>(null) }
    val bubbles = remember(feelings, types) { bubblesOf(feelings, types, dayOf) }
    if (bubbles.isEmpty()) return
    val about = bubbles.flatMap { b -> b.personIds.map { it to b.x } }.filter { it.first in people }
        .groupBy({ it.first }, { it.second }).entries.sortedByDescending { it.value.size }.take(10)
        .sortedBy { e -> e.value.min() }
        .let { list -> list.mapIndexed { i, e -> e.key to Offset(LEFT + (i + 0.5f) * COL * 7 / list.size, PEOPLE_Y) } }
    val height = if (about.isNotEmpty()) PEOPLE_Y + 52 else PEOPLE_Y - 30
    val measurer = rememberTextMeasurer(cacheSize = 64)
    val chosen = bubbles.firstOrNull { it.day to it.type.id == open }
    fun lit(typeId: String, ids: Set<String>) = follow == null || follow == typeId || follow in ids
    // How each day felt on the whole.
    val mood = (0..6).mapNotNull { day ->
        val tones = bubbles.filter { it.day == day }.flatMap { b -> List(b.felt.size) { b.type.tone } }
        if (tones.isEmpty()) null else day to tones.average().toFloat()
    }
    val best = mood.maxByOrNull { it.second }?.first
    val worst = mood.minByOrNull { it.second }?.first
    // What was tagged with the person being looked at, feeling by feeling.
    val tagged = follow?.takeIf { it in people }?.let { id ->
        bubbles.filter { id in it.personIds }.sortedBy { it.day }.joinToString { "${it.type.name} (${weekdays[it.day]})" }
    }

    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(Night.ground).padding(vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Column(Modifier.padding(horizontal = 16.dp)) {
            Text("Feelings", style = Type.heading.copy(color = Night.ink))
            Text("${feelings.size} logged. Tap a circle to read it, or a person to see theirs.", style = Type.bodySmall.copy(color = Night.dim))
            Text(
                "Each circle is a feeling on a day: the higher, the better you felt, and the bigger, the more often. The white line is each day’s average.",
                style = Type.bodySmall.copy(color = Night.dim),
            )
            if (best != null && worst != null && best != worst) {
                Text("Best day ${weekdays[best]}, hardest ${weekdays[worst]}.", style = Type.bodySmall.copy(color = Night.ink, fontWeight = FontWeight.SemiBold))
            }
        }
        Box(Modifier.horizontalScroll(rememberScrollState())) {
            Canvas(
                Modifier.size(WIDE.dp, height.dp).semantics { contentDescription = "Feelings by day and tone" }
                    .pointerInput(bubbles) {
                        detectTapGestures { p ->
                            val at = p / density
                            val bubble = bubbles.firstOrNull { hypot(it.x - at.x, it.y - at.y) <= it.r + 8 }
                            val person = about.firstOrNull { hypot(it.second.x - at.x, it.second.y - at.y) <= 24 }?.first
                            val key = bubble?.let { it.day to it.type.id }
                            open = key.takeIf { it != open }
                            follow = if (person != null) person.takeIf { it != follow } else open?.second
                        }
                    },
            ) {
                drawContext.canvas.save()
                drawContext.transform.scale(density, density, Offset.Zero)
                weekdays.forEachIndexed { i, name ->
                    drawLine(Night.hair.copy(alpha = 0.07f), Offset(LEFT + i * COL, 36f), Offset(LEFT + i * COL, MIDDLE + 4 * TONE + 26), 1f)
                    words(measurer, name, LEFT + (i + 0.5f) * COL, 16f, 12f, Night.dim, COL)
                }
                drawLine(Night.hair, Offset(0f, MIDDLE), Offset(WIDE, MIDDLE), 1f)
                words(measurer, "felt good", 30f, MIDDLE - 3 * TONE, 10f, Night.dim, 60f)
                words(measurer, "neutral", 30f, MIDDLE, 10f, Night.dim, 60f)
                words(measurer, "felt bad", 30f, MIDDLE + 3 * TONE, 10f, Night.dim, 60f)
                val averages = mood.map { Offset(LEFT + (it.first + 0.5f) * COL, MIDDLE - it.second * TONE) }
                averages.zipWithNext().forEach { (a, b) ->
                    drawPath(across(a, b), Night.ink.copy(alpha = 0.12f), style = Stroke(9f, cap = StrokeCap.Round))
                    drawPath(across(a, b), Night.ink.copy(alpha = 0.55f), style = Stroke(2f, cap = StrokeCap.Round))
                }
                averages.forEach { drawCircle(Night.ink.copy(alpha = 0.8f), 3.5f, it) }
                for (b in bubbles) for ((id, at) in about) {
                    if (id !in b.personIds || (follow != id && follow != b.type.id)) continue
                    val alpha = 0.85f
                    val mid = (b.y + at.y) / 2 + 30
                    val path = Path().apply {
                        moveTo(b.x, b.y + b.r)
                        cubicTo(b.x, mid, at.x, mid, at.x, at.y - 18)
                    }
                    drawPath(path, hex(b.type.color).copy(alpha = alpha), style = Stroke(1.3f))
                }
                val kinds = bubbles.map { it.type.id }.distinct()
                for (b in bubbles.filter { it.type.id == follow }) {
                    val next = bubbles.filter { it.type.id == b.type.id && it.day > b.day }.minByOrNull { it.day } ?: continue
                    val bow = listOf(-26f, 20f, -12f, 32f)[kinds.indexOf(b.type.id) % 4]
                    val alpha = 1f
                    drawPath(across(Offset(b.x, b.y), Offset(next.x, next.y), bow), hex(b.type.color).copy(alpha = alpha), style = Stroke(2f))
                }
                for (b in bubbles) {
                    val alpha = if (lit(b.type.id, b.personIds)) 1f else 0.2f
                    val centre = Offset(b.x, b.y)
                    val color = hex(b.type.color)
                    drawCircle(color.copy(alpha = 0.22f * alpha), b.r + 7, centre)
                    drawCircle(color.copy(alpha = alpha), b.r, centre)
                    if (chosen === b) drawCircle(Night.ink, b.r + 3, centre, style = Stroke(2f))
                    if (b.felt.size > 1) words(measurer, "${b.felt.size}", b.x, b.y, 12f, Night.ground, b.r * 2, FontWeight.SemiBold)
                    words(measurer, b.type.name, b.x, b.y + b.r + 12, 10.5f, Night.ink.copy(alpha = alpha), COL - 10)
                    val whom = withWhom(b.personIds, people)
                    if (whom.isNotEmpty()) words(measurer, whom, b.x, b.y + b.r + 25, 9.5f, Night.dim.copy(alpha = alpha), COL - 10)
                }
                for ((id, at) in about) {
                    val alpha = if (follow == null || follow == id || bubbles.any { it.type.id == follow && id in it.personIds }) 1f else 0.2f
                    val name = people.getValue(id)
                    drawCircle(Night.card2.copy(alpha = alpha), 18f, at)
                    words(measurer, initials(name), at.x, at.y, 11f, Night.ink.copy(alpha = alpha), 36f, FontWeight.SemiBold)
                    words(measurer, name, at.x, at.y + 30, 10.5f, Night.dim.copy(alpha = alpha), min(80f, WIDE / about.size))
                }
                drawContext.canvas.restore()
            }
        }
        if (!tagged.isNullOrEmpty()) {
            Text("Tagged with ${people[follow]}: $tagged", style = Type.bodySmall.copy(color = Night.ink), modifier = Modifier.padding(horizontal = 16.dp))
        }
        chosen?.let { b ->
            Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("${b.type.name}, ${weekdays[b.day]}", style = Type.body.copy(color = hex(b.type.color), fontWeight = FontWeight.SemiBold))
                b.felt.forEach { f ->
                    val names = f.personIds.mapNotNull(people::get)
                    Text(f.note ?: "No note", style = Type.body.copy(color = Night.ink))
                    if (names.isNotEmpty()) Text("about ${names.joinToString()}", style = Type.bodySmall.copy(color = Tokens.text3))
                }
            }
        }
    }
}
