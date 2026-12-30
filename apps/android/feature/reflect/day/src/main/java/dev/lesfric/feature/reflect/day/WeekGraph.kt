package dev.lesfric.feature.reflect.day

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.neverEqualPolicy
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** The colours of the dark surface the week is drawn on, as on the web. */
internal object Night {
    val ground = Color(0xFF0E0F12)
    val card = Color(0xFF1B1D22)
    val card2 = Color(0xFF282B32)
    val hair = Color(0x1AFFFFFF)
    val ink = Color(0xFFF4F5F7)
    val dim = Color(0xFF9298A4)
    val plan = Color(0xFF8B7CF6)
    val done = Color(0xFF1FD5EE)
    val off = Color(0xFFF5A524)
}

private class View(val x: Float, val y: Float, val k: Float)

/** A box in the graph's own units, which the ‹ › buttons can go to. */
private class Stop(val id: String, val name: String, val box: Rect)

/** Below this size names are hard to read, so one stop is shown instead of everything. */
private const val READABLE = 0.72f
private const val MARGIN = 14f
private fun zoomed(k: Float) = k.coerceIn(0.25f, 1.8f)

/** [box] in the middle of a surface of this size. What doesn't fit runs off the top, where the people are. */
private fun frame(box: Rect, width: Float, height: Float, least: Float): View {
    val w = max(120f, width - MARGIN * 2)
    val h = max(120f, height - MARGIN * 2)
    val k = zoomed(max(least, minOf(1.12f, w / box.width, h / box.height)))
    return View(
        MARGIN + w / 2 - box.center.x * k,
        min(MARGIN + h / 2 - box.center.y * k, MARGIN + h - box.bottom * k),
        k,
    )
}

/**
 * The week in one picture: you among your people, and the goal trees side by side below. A pick is
 * violet and fills with cyan as it gets done; what nobody planned is outlined in amber. Tapping
 * anything lights up what it belongs with.
 */
@Composable
internal fun WeekGraph(
    week: WeekReview,
    goals: List<WeekChoice>,
    people: List<WeekPerson>,
    selected: String?,
    height: Int,
    onGoal: (WeekChoice) -> Unit,
    onPerson: (WeekPerson) -> Unit,
    /** Looking back: nothing is locked, and people are only marked as seen or missed. */
    past: Boolean = false,
    /** Goals whose timer is running. */
    running: Set<String> = emptySet(),
    /** A goal or person to bring to the middle, and when it was asked for. */
    focus: Pair<String, Long>? = null,
    onYou: (() -> Unit)? = null,
    onHold: ((WeekTarget) -> Unit)? = null,
) {
    val forest = remember(goals) { layoutForest(goals) }
    val byId = remember(forest) { forest.nodes.associateBy { it.goal.id } }
    val (sky, rings) = remember(people, forest) { layoutOrbit(people, byId.keys) }
    val picks = picksOf(week)
    val picked = picks.associateBy { it.id }

    var size by remember { mutableStateOf(Size.Zero) }
    var view by remember { mutableStateOf(View(0f, 0f, 1f)) }
    var gliding by remember { mutableStateOf<Job?>(null) }
    val scope = rememberCoroutineScope()
    val density = LocalDensity.current.density
    val reach = rings.lastOrNull() ?: Orbit(0f, 0f)
    // You and the people around you hang over whichever tree is being looked at.
    var at by remember { mutableStateOf<String?>(null) }
    val over = forest.trees.firstOrNull { it.root.id == at }
    val youX = over?.let { it.x + it.width / 2 } ?: forest.width / 2
    val youY = -reach.ry - 94
    val top = if (sky.isNotEmpty()) youY - reach.ry - 34 else -34f
    val half = if (sky.isNotEmpty()) reach.rx + 62 else 0f
    val left = min(-14f, forest.width / 2 - half)
    val all = Rect(left, top, max(forest.width + 14, forest.width / 2 + half), forest.height + 26)
    val stops = forest.trees.map { t ->
        val wide = max(t.width + 48, half * 2)
        val middle = t.x + t.width / 2
        Stop(t.root.id, t.root.name, Rect(middle - wide / 2, top, middle + wide / 2, forest.height + 26))
    }
    fun everything() = frame(all, size.width, size.height, 0f)
    fun glide(to: View) {
        val from = view
        gliding?.cancel()
        gliding = scope.launch {
            animate(0f, 1f, animationSpec = tween(650, easing = FastOutSlowInEasing)) { t, _ ->
                view = View(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, from.k + (to.k - from.k) * t)
            }
        }
    }

    // Only a new width or a different map is framed afresh, so picking doesn't move what is looked at.
    LaunchedEffect(size.width, all.width, all.height) {
        if (size.width == 0f) return@LaunchedEffect
        val whole = everything()
        val main = picks.firstNotNullOfOrNull { byId[it.id] }?.path?.first()
        val first = stops.firstOrNull { it.id == main } ?: stops.firstOrNull()
        view = if (whole.k >= READABLE || first == null) whole else frame(first.box, size.width, size.height, 0.5f)
    }
    LaunchedEffect(focus) {
        val spot = focus?.let { byId[it.first] } ?: return@LaunchedEffect
        val k = max(view.k, 0.85f)
        glide(View(size.width / 2 - spot.x * k, size.height / 2 - spot.y * k, k))
    }

    val middle = (size.width / 2 - view.x) / view.k
    val index = stops.indices.minByOrNull { abs(stops[it].box.center.x - middle) } ?: 0
    val whole = everything()
    val crowded = stops.size > 1 && (whole.k < READABLE || view.k > whole.k * 1.15f)
    val near = if (size.width == 0f || view.k <= whole.k * 1.15f) null else stops.getOrNull(index)?.id
    LaunchedEffect(near) { at = near }

    // What belongs with the thing tapped.
    val lit: Set<String>? = selected?.takeIf { id -> id in byId || sky.any { it.person.id == id } }?.let { id ->
        val out = mutableSetOf(id)
        val own = if (id in byId) listOf(id) else sky.first { it.person.id == id }.person.goalIds
        for (n in forest.nodes) if (own.any { it in n.path }) out += n.path
        if (id in byId) for (s in sky) if (s.person.goalIds.any { it in out && byId[it]?.path?.contains(id) == true }) out += s.person.id
        out
    }
    fun dim(id: String) = lit != null && id !in lit

    fun tapped(p: Offset, held: Boolean) {
        val x = (p.x - view.x) / view.k
        val y = (p.y - view.y) / view.k
        val node = forest.nodes.firstOrNull { abs(x - it.x) <= NODE_W / 2 && abs(y - it.y) <= NODE_H / 2 }
        if (node != null) {
            val pick = picked[node.goal.id]
            if (!held) onGoal(node.goal) else if (pick != null) onHold?.invoke(pick)
            return
        }
        if (sky.isEmpty() || held) return
        val star = sky.firstOrNull { abs(x - youX - it.x) <= 30 && y - youY - it.y in -30f..56f }
        if (star != null) onPerson(star.person) else if (abs(x - youX) <= 44 && abs(y - youY) <= 44) onYou?.invoke()
    }
    // The gesture loop outlives a composition, so it is handed each new one's picture of things.
    val tap = remember { mutableStateOf<(Offset, Boolean) -> Unit>({ _, _ -> }, neverEqualPolicy()) }
    SideEffect { tap.value = ::tapped }

    val measurer = rememberTextMeasurer(cacheSize = 256)
    val flow by rememberInfiniteTransition(label = "flow").animateFloat(
        0f, 40f, infiniteRepeatable(tween(1400, easing = LinearEasing)), label = "flow",
    )
    val flowing = forest.nodes.filter { it.goal.id in running }.flatMap { it.path }.toSet()
    val charged = chargedLinks(forest.nodes, picked.keys)
    val below = forest.nodes.groupBy { it.goal.parentId }.mapValues { (_, list) -> list.sumOf { it.goal.focusedMinutes } }
    val ghosts = if (past) emptySet() else week.previous.map { it.id }.toSet()

    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(Night.ground)) {
        Canvas(
            Modifier.fillMaxWidth().height(height.dp).clipToBounds()
                .semantics { contentDescription = "Goals and people" }
                .onSizeChanged { size = Size(it.width / density, it.height / density) }
                .pointerInput(Unit) {
                    awaitEachGesture {
                        val down = awaitFirstDown()
                        gliding?.cancel()
                        var moved = Offset.Zero
                        // Sideways drags and pinches move the graph; up and down is left to the page.
                        var mine = false
                        var theirs = false
                        var held = false
                        var last = down.uptimeMillis
                        while (true) {
                            val waiting = !mine && !theirs && !held && moved.getDistance() <= viewConfiguration.touchSlop
                            // Held long enough, counted from when the finger landed, however much it trembles.
                            val event = if (waiting) withTimeoutOrNull((550 - (last - down.uptimeMillis)).coerceAtLeast(1)) { awaitPointerEvent() }
                            else awaitPointerEvent()
                            if (event == null) {
                                held = true
                                tap.value(down.position / density, true)
                                continue
                            }
                            last = event.changes.first().uptimeMillis
                            val pressed = event.changes.filter { it.pressed }
                            if (pressed.isEmpty()) {
                                val up = event.changes.first()
                                if (!mine && !theirs && !held && !up.isConsumed) tap.value(up.position / density, false)
                                break
                            }
                            if (theirs) continue
                            if (pressed.size > 1) mine = true
                            if (!mine) {
                                val change = pressed.first()
                                moved += change.positionChange()
                                if (moved.getDistance() > viewConfiguration.touchSlop) {
                                    if (abs(moved.x) > abs(moved.y)) mine = true else theirs = true
                                }
                            }
                            if (mine) {
                                val zoom = event.calculateZoom()
                                val pan = event.calculatePan() / density
                                val centre = event.calculateCentroid() / density
                                if (centre.x.isFinite()) {
                                    val k = zoomed(view.k * zoom)
                                    val by = k / view.k
                                    view = View(centre.x - (centre.x - view.x) * by + pan.x, centre.y - (centre.y - view.y) * by + pan.y, k)
                                }
                                event.changes.forEach { it.consume() }
                            }
                        }
                    }
                },
        ) {
            withTransform({
                translate(view.x * density, view.y * density)
                scale(view.k * density, view.k * density, Offset.Zero)
            }) {
                // Each category that is picked rings its trees.
                for (t in forest.trees) {
                    val own = t.root.categoryId?.let(picked::get) ?: continue
                    val box = Rect(t.x - 16, -16f, t.x + t.width + 16, t.height + 16)
                    drawRoundRect(Night.plan.copy(alpha = 0.35f), box.topLeft, box.size, CornerRadius(30f), Stroke(2f))
                    val done = (own.focusedMinutes / max(1, own.minutes).toFloat()).coerceIn(0f, 1f)
                    drawRoundRect(Night.done, Offset(box.left + 30, box.bottom + 5), Size((box.width - 60) * done, 3f), CornerRadius(2f))
                    words(measurer, "${own.name} · ${hoursText(own.focusedMinutes)} of ${hoursText(own.minutes)}", t.x + t.width / 2, -26f, 12f, Night.dim, t.width + 60)
                }
                // Who worked on what.
                for (s in sky) for (id in s.person.goalIds) {
                    val goal = byId[id] ?: continue
                    if (!s.person.seen) continue
                    val isLit = lit != null && s.person.id in lit && id in lit
                    if (at != null && goal.path.first() != at && !isLit) continue
                    val alpha = if (isLit) 0.9f else if (dim(s.person.id) || dim(id)) 0.05f else 0.3f
                    drawPath(
                        curve(youX + s.x, youY + s.y + 24, goal.x, goal.y - NODE_H / 2), Night.done.copy(alpha = alpha),
                        style = Stroke(1.4f, cap = StrokeCap.Round, pathEffect = PathEffect.dashPathEffect(floatArrayOf(2f, 6f))),
                    )
                }
                for (n in forest.nodes) {
                    val parent = n.path.getOrNull(n.path.size - 2)?.let(byId::get) ?: continue
                    val path = curve(parent.x, parent.y + NODE_H / 2, n.x, n.y - NODE_H / 2)
                    val alpha = if (dim(n.goal.id)) 0.1f else 1f
                    drawPath(path, if (lit?.contains(n.goal.id) == true) Night.ink.copy(alpha = 0.6f) else Night.hair.copy(alpha = 0.16f * alpha), style = Stroke(2f))
                    if (n.goal.id in charged) {
                        drawPath(path, Night.plan.copy(alpha = 0.3f * alpha), style = Stroke(7f, cap = StrokeCap.Round))
                        drawPath(path, Night.plan.copy(alpha = alpha), style = Stroke(2.4f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(14f, 6f), 40 - flow)))
                    }
                    if (n.goal.id in flowing) {
                        drawPath(path, Night.done, style = Stroke(4f, cap = StrokeCap.Round, pathEffect = PathEffect.dashPathEffect(floatArrayOf(3f, 17f), 40 - flow)))
                    }
                }
                for (n in forest.nodes) {
                    val goal = n.goal
                    val pick = picked[goal.id]
                    val covered = goal.categoryId != null && goal.categoryId in picked
                    // Only on the goal it was spent on, not again on every goal above.
                    val own = goal.focusedMinutes - (below[goal.id] ?: 0)
                    val off = pick == null && !covered && goal.blockedBy == null && own >= 2
                    val locked = !past && goal.blockedBy != null && pick == null
                    val block = if (locked) inTheWay(week, goal.id) else null
                    val sub = when {
                        pick != null -> "${hoursText(pick.focusedMinutes)} of ${hoursText(pick.minutes)}"
                        block != null -> block.first.firstOrNull()?.let { "in ${it.name}" } ?: "${block.second.size} picked below"
                        goal.focusedMinutes > 0 -> hoursText(goal.focusedMinutes) + if (off) " unplanned" else ""
                        else -> ""
                    }
                    val alpha = if (dim(goal.id)) 0.18f else if (locked) 0.45f else 1f
                    val at0 = Offset(n.x - NODE_W / 2, n.y - NODE_H / 2)
                    val box = Size(NODE_W, NODE_H)
                    val round = CornerRadius(17f)
                    if (pick != null) drawRoundRect(Night.plan.copy(alpha = 0.22f * alpha), at0 - Offset(7f, 7f), Size(NODE_W + 14, NODE_H + 14), CornerRadius(24f))
                    drawRoundRect(if (pick != null) Night.plan.copy(alpha = alpha) else Night.card.copy(alpha = alpha), at0, box, round)
                    val share = pick?.let { (it.focusedMinutes / max(1, it.minutes).toFloat()).coerceIn(0f, 1f) } ?: 0f
                    if (share > 0f) {
                        val shape = Path().apply { addRoundRect(androidx.compose.ui.geometry.RoundRect(Rect(at0, box), round)) }
                        clipPath(shape) { drawRect(Night.done.copy(alpha = 0.85f * alpha), at0, Size(NODE_W * share, NODE_H)) }
                    }
                    val ghost = pick == null && goal.id in ghosts
                    val edge = when {
                        selected == goal.id -> Night.ink
                        off -> Night.off
                        ghost -> Night.plan
                        else -> Night.hair
                    }
                    drawRoundRect(
                        edge.copy(alpha = edge.alpha * alpha), at0, box, round,
                        Stroke(if (selected == goal.id) 2.5f else 1.5f, pathEffect = if (ghost) PathEffect.dashPathEffect(floatArrayOf(5f, 5f)) else null),
                    )
                    if (pick != null && pick.focusedMinutes > pick.minutes) {
                        drawRoundRect(Night.done.copy(alpha = alpha), at0 - Offset(5f, 5f), Size(NODE_W + 10, NODE_H + 10), CornerRadius(22f), Stroke(1.5f))
                    }
                    val ink = if (share > 0f) Night.ground else Night.ink
                    val name = if (pick?.main == true) "♛ ${goal.name}" else goal.name
                    words(measurer, name, n.x, if (sub.isEmpty()) n.y else n.y - 8, 13.5f, ink.copy(alpha = alpha), NODE_W - 16, FontWeight.SemiBold)
                    if (sub.isNotEmpty()) words(measurer, sub, n.x, n.y + 13, 11f, (if (pick != null) ink else if (off) Night.off else Night.dim).copy(alpha = alpha), NODE_W - 16)
                }
                if (sky.isNotEmpty()) {
                    val you = Offset(youX, youY)
                    for (ring in rings) drawOval(Night.hair.copy(alpha = 0.08f), you - Offset(ring.rx, ring.ry), Size(ring.rx * 2, ring.ry * 2), style = Stroke(1f))
                    for (s in sky) {
                        val pick = s.person.id in picked
                        if (!pick && !s.person.seen) continue
                        val color = if (!s.person.seen) Night.plan else if (pick) Night.done else Night.off
                        drawLine(color.copy(alpha = if (dim(s.person.id)) 0.1f else 0.55f), you, you + Offset(s.x, s.y), 1.6f)
                    }
                    val together = picked["people"]
                    val faded = lit != null && sky.none { it.person.id in lit }
                    val a = if (faded) 0.25f else 1f
                    drawCircle(Night.ink.copy(alpha = a), 33f, you)
                    if (selected == "people") drawCircle(Night.plan, 33f, you, style = Stroke(3f))
                    if (together != null) {
                        val share = (together.focusedMinutes / max(1, together.minutes).toFloat()).coerceIn(0f, 1f)
                        drawCircle(Night.plan.copy(alpha = 0.45f * a), 41f, you, style = Stroke(3f))
                        drawArc(Night.done.copy(alpha = a), -90f, 360 * share, false, you - Offset(41f, 41f), Size(82f, 82f), style = Stroke(3.5f, cap = StrokeCap.Round))
                    }
                    words(measurer, "You", you.x, if (together == null) you.y else you.y - 7, 15f, Night.ground, 60f, FontWeight.SemiBold)
                    if (together != null) words(measurer, hoursText(together.focusedMinutes), you.x, you.y + 11, 10.5f, Color(0xFF4D525D), 60f)
                    for (s in sky) {
                        val p = s.person
                        val pick = p.id in picked
                        val late = !past && !p.seen && overdue(p)
                        val alpha = if (dim(p.id)) 0.18f else if (late && !pick) 0.55f else 1f
                        val c = you + Offset(s.x, s.y)
                        val fill = if (p.seen) (if (pick) Night.done else Night.card2) else if (pick) Night.plan else Night.card
                        if (pick) drawCircle(fill.copy(alpha = 0.22f * alpha), 30f, c)
                        drawCircle(fill.copy(alpha = alpha), 23f, c)
                        val edge = if (selected == p.id) Night.ink else if (p.seen && !pick) Night.off else if (!pick && p.id in ghosts) Night.plan else Night.hair
                        drawCircle(edge.copy(alpha = edge.alpha * alpha), 23f, c, style = Stroke(if (selected == p.id) 2.5f else 1.5f))
                        words(measurer, initials(p.name), c.x, c.y, 13f, (if (p.seen && pick) Night.ground else Night.ink).copy(alpha = alpha), 46f, FontWeight.SemiBold)
                        words(measurer, p.name, c.x, c.y + 35, 11f, Night.dim.copy(alpha = alpha), 82f)
                        if (late) words(measurer, "${gap(p.daysSince ?: 0)}, usually ${gap(p.usualGapDays ?: 0)}", c.x, c.y + 49, 10f, Night.off.copy(alpha = alpha), 90f)
                    }
                }
            }
        }
        // The controls have their own row, so they never lie over the graph.
        Row(
            Modifier.fillMaxWidth().padding(10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            if (crowded) {
                Round("‹", "Goal before", index > 0) { glide(frame(stops[index - 1].box, size.width, size.height, 0.5f)) }
                Text(
                    stops.getOrNull(index)?.name.orEmpty(), maxLines = 1, overflow = TextOverflow.Ellipsis,
                    style = Type.label.copy(color = Night.ink, textAlign = TextAlign.Center),
                    modifier = Modifier.weight(1f).clickable { glide(frame(stops[index].box, size.width, size.height, 0.5f)) },
                )
                Round("›", "Goal after", index < stops.lastIndex) { glide(frame(stops[index + 1].box, size.width, size.height, 0.5f)) }
            } else {
                Box(Modifier.weight(1f))
            }
            fun zoom(by: Float) {
                val k = zoomed(view.k * by)
                val to = k / view.k
                glide(View(size.width / 2 - (size.width / 2 - view.x) * to, size.height / 2 - (size.height / 2 - view.y) * to, k))
            }
            Round("−", "Zoom out") { zoom(0.8f) }
            Round("+", "Zoom in") { zoom(1.25f) }
            Round("⤢", "Show everything") { glide(everything()) }
        }
    }
}

@Composable
private fun Round(text: String, about: String, enabled: Boolean = true, onClick: () -> Unit) {
    Box(
        Modifier.size(34.dp).clip(CircleShape).background(Night.card2).clickable(enabled = enabled, onClick = onClick)
            .semantics { contentDescription = about },
        contentAlignment = Alignment.Center,
    ) { Text(text, style = Type.body.copy(color = if (enabled) Night.ink else Tokens.text3)) }
}

private fun gap(days: Int) = if (days < 14) "${days}d" else "${(days / 7.0).roundToInt()}w"

private fun curve(x1: Float, y1: Float, x2: Float, y2: Float) = Path().apply {
    val mid = (y1 + y2) / 2
    moveTo(x1, y1)
    cubicTo(x1, mid, x2, mid, x2, y2)
}

/** [text] centred on a point, on one line, cut short if it is wider than [width]. In the graph's units. */
internal fun DrawScope.words(
    measurer: TextMeasurer, text: String, x: Float, y: Float, size: Float, color: Color, width: Float,
    weight: FontWeight = FontWeight.Normal,
) {
    val laid = measurer.measure(
        text, Type.body.copy(fontSize = size.sp, lineHeight = (size * 1.3f).sp, color = Color.Black, fontWeight = weight),
        overflow = TextOverflow.Ellipsis, maxLines = 1, softWrap = false,
        constraints = Constraints(maxWidth = width.roundToInt().coerceAtLeast(1)), density = Density(1f, 1f),
    )
    drawText(laid, color, Offset(x - laid.size.width / 2f, y - laid.size.height / 2f))
}
