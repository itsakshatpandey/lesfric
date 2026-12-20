package dev.lesfric.feature.reflect.commit.ui

import dev.lesfric.core.ui.IconTap
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.sp
import dev.lesfric.core.ui.card
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Shape
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.StatusDot
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.dotGrid
import dev.lesfric.feature.reflect.commit.data.CommitRepository
import dev.lesfric.feature.reflect.commit.data.TimeStatsSource
import dev.lesfric.feature.reflect.commit.domain.hours
import dev.lesfric.feature.reflect.commit.domain.GoalTree
import dev.lesfric.feature.reflect.commit.domain.Point
import dev.lesfric.feature.reflect.commit.domain.TreeLayout
import dev.lesfric.feature.reflect.commit.domain.layoutTree
import dev.lesfric.feature.reflect.commit.domain.collapsedIds
import dev.lesfric.feature.reflect.commit.domain.plural
import dev.lesfric.feature.reflect.commit.domain.summarise
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlin.math.roundToInt

private val NodeW = 168.dp
private val NodeH = 88.dp
private val GapX = 22.dp
private val GapY = 64.dp

private sealed interface TreeSheet {
    data class Actions(val node: GoalTree) : TreeSheet
    data class Add(val node: GoalTree) : TreeSheet
    data class Edit(val node: GoalTree) : TreeSheet
    data class Delete(val node: GoalTree) : TreeSheet
}

private class Drag(val node: GoalTree, val pointer: Offset)

@Composable
internal fun TreeScreen(repo: CommitRepository, timeStats: TimeStatsSource, id: String, onBack: () -> Unit, onOpenGoal: (String) -> Unit) {
    val tree = load(repo, id) { repo.tree(id) }
    // The root's own parent isn't part of the tree, but deleting the root needs its name.
    val rootGoal = load(repo, id) { repo.goal(id) }
    val totals = load(repo, "task-totals") { timeStats.taskTotals() }.data
    var sheet by remember { mutableStateOf<TreeSheet?>(null) }
    // Goals the user has opened or closed, against what the tree does by itself.
    var toggled by remember { mutableStateOf(emptySet<String>()) }
    val collapsed = remember(tree.data, toggled) { tree.data?.let { collapsedIds(it, toggled) }.orEmpty() }
    var moveError by remember { mutableStateOf<Throwable?>(null) }
    var pinError by remember { mutableStateOf<Throwable?>(null) }
    var pendingMove by remember { mutableStateOf<Pair<String, String>?>(null) }
    val scope = rememberCoroutineScope()

    fun move(goalId: String, parentId: String, clamp: Boolean = false) {
        pendingMove = goalId to parentId
        scope.launch {
            try {
                repo.updateGoal(goalId, buildJsonObject { put("parentGoalId", parentId) }, clamp)
                moveError = null
            } catch (e: Exception) {
                moveError = e
            }
        }
    }

    Column(Modifier.fillMaxSize().safeDrawingPadding()) {
        Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 16.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            IconTap(Icons.AutoMirrored.Rounded.ArrowBack, "Back", onBack)
            Label("Tree", Modifier.padding(start = 4.dp, end = 12.dp))
            Text(tree.data?.name.orEmpty(), style = Type.name, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        val root = tree.data
        if (root != null) {
            TreeCanvas(root, collapsed, totals, onOpen = { onOpenGoal(it.id) }, onActions = { sheet = TreeSheet.Actions(it) }, onMove = { node, parent -> move(node.id, parent.id) })
        } else if (tree.error != null) {
            Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                ErrorNote(tree.error)
                LButton("Try again", tree.retry)
            }
        }
    }

    val root = tree.data ?: return
    val dismiss = { sheet = null }
    when (val s = sheet) {
        is TreeSheet.Actions -> Sheet(s.node.name, dismiss) {
            LButton("Open goal", { dismiss(); onOpenGoal(s.node.id) }, Modifier.fillMaxWidth(), variant = Variant.Primary)
            LButton("Add sub-goal", { sheet = TreeSheet.Add(s.node) }, Modifier.fillMaxWidth())
            LButton(if (s.node.isFocused) "Unpin from focus" else "Pin to focus", {
                dismiss()
                scope.launch {
                    try {
                        repo.updateGoal(s.node.id, buildJsonObject { put("isFocused", !s.node.isFocused) })
                    } catch (e: Exception) {
                        pinError = e
                    }
                }
            }, Modifier.fillMaxWidth())
            LButton("Edit", { sheet = TreeSheet.Edit(s.node) }, Modifier.fillMaxWidth())
            if (s.node.children.isNotEmpty()) {
                val closed = s.node.id in collapsed
                LButton(if (closed) "Expand branch" else "Collapse branch", {
                    toggled = if (s.node.id in toggled) toggled - s.node.id else toggled + s.node.id
                    dismiss()
                }, Modifier.fillMaxWidth())
            }
            LButton("Delete", { sheet = TreeSheet.Delete(s.node) }, Modifier.fillMaxWidth(), variant = Variant.Danger)
        }
        is TreeSheet.Add -> GoalFormSheet(repo, null, s.node.asGoal(), dismiss)
        is TreeSheet.Edit -> GoalFormSheet(repo, s.node.asGoal(), null, dismiss)
        is TreeSheet.Delete -> {
            val isRoot = s.node.id == root.id
            if (!isRoot || rootGoal.data != null) {
                val parentName = if (isRoot) rootGoal.data?.path?.lastOrNull()?.name else s.node.parentGoalId?.let { root.find(it)?.name }
                DeleteGoalSheet(repo, s.node.asGoal(), parentName, dismiss, onDeleted = { if (isRoot) onBack() })
            }
        }
        null -> Unit
    }
    pinError?.let { error ->
        Sheet("Couldn't change the focus", { pinError = null }) { WriteError(error) }
    }
    moveError?.let { error ->
        Sheet("Couldn't move that goal", { moveError = null }) {
            WriteError(error) { pendingMove?.let { (g, p) -> move(g, p, clamp = true) } }
            LButton("Leave it where it was", { moveError = null }, Modifier.fillMaxWidth())
        }
    }
}

@Composable
internal fun TreeCanvas(
    root: GoalTree,
    collapsed: Set<String>,
    /** Minutes tracked per task, for each goal's share of the tree's time. Null leaves it out. */
    totals: Map<String, Int>?,
    onOpen: (GoalTree) -> Unit,
    onActions: ((GoalTree) -> Unit)?,
    onMove: ((GoalTree, GoalTree) -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val density = LocalDensity.current
    val w = with(density) { NodeW.toPx() }
    val h = with(density) { NodeH.toPx() }
    val layout = remember(root, collapsed) {
        with(density) { layoutTree(root, collapsed, w, h, GapX.toPx(), GapY.toPx()) }
    }
    val nodes = remember(root, collapsed) {
        buildList {
            fun visit(n: GoalTree) {
                add(n)
                if (n.id !in collapsed) n.children.forEach(::visit)
            }
            visit(root)
        }
    }

    // When the layout changes, nodes glide from where they were; new ones grow out of their parent.
    val progress = remember { Animatable(1f) }
    val anim = remember { object { var from: Map<String, Point> = emptyMap(); var to: TreeLayout? = null } }
    if (anim.to !== layout) {
        val old = anim.to
        anim.from = if (old == null) emptyMap() else {
            val t = progress.value
            old.positions.mapValues { (id, p) -> anim.from[id]?.let { lerp(it, p, t) } ?: p }
        }
        anim.to = layout
    }
    LaunchedEffect(layout) {
        if (anim.from.isNotEmpty()) {
            progress.snapTo(0f)
            progress.animateTo(1f, tween(420, easing = FastOutSlowInEasing))
        }
    }
    val parentOf = remember(nodes) { nodes.flatMap { p -> p.children.map { it.id to p.id } }.toMap() }
    fun positionOf(id: String): Point {
        val to = layout.positions.getValue(id)
        val from = anim.from[id] ?: parentOf[id]?.let { anim.from[it] } ?: return to
        return lerp(from, to, progress.value)
    }

    var drag by remember { mutableStateOf<Drag?>(null) }
    val haptics = LocalHapticFeedback.current
    val currentLayout by rememberUpdatedState(layout)
    val currentNodes by rememberUpdatedState(nodes)

    fun targetOf(d: Drag): GoalTree? {
        val hit = currentNodes.firstOrNull { n ->
            val p = currentLayout.positions.getValue(n.id)
            d.pointer.x in p.x..p.x + w && d.pointer.y in p.y..p.y + h
        } ?: return null
        return hit.takeIf { d.node.find(it.id) == null && it.id != d.node.parentGoalId }
    }
    val target = drag?.let(::targetOf)

    fun minutesOf(goal: GoalTree) = totals?.let { by -> summarise(goal).taskIds.sumOf { by[it] ?: 0 } }
    val treeMinutes = minutesOf(root) ?: 0

    BoxWithConstraints(modifier.fillMaxSize().clipToBounds()) {
        val viewW = constraints.maxWidth.toFloat()
        var scale by remember { mutableFloatStateOf(0f) }
        var pan by remember { mutableStateOf(Offset.Zero) }
        val top = with(density) { 28.dp.toPx() }
        fun fit() {
            scale = minOf(1f, viewW / (layout.width + top))
            // The preview on the goal page can't be panned, so all of it has to fit.
            if (onMove == null) scale = minOf(scale, constraints.maxHeight / (layout.height + 2 * top))
            scale = scale.coerceAtLeast(if (onMove == null) 0.15f else 0.4f)
            val rootX = layout.positions.getValue(root.id).x + w / 2
            val x = if (layout.width * scale <= viewW) (viewW - layout.width * scale) / 2 else viewW / 2 - rootX * scale
            pan = Offset(x, top)
        }
        if (scale == 0f) fit()

        Box(
            Modifier.fillMaxSize()
                .dotGrid(with(density) { 26.dp.toPx() } * scale, pan)
                .pointerInput(Unit) {
                    if (onMove == null) return@pointerInput // let the page scroll
                    detectTransformGestures { centroid, panChange, zoom, _ ->
                        val next = (scale * zoom).coerceIn(0.3f, 2f)
                        pan = centroid + panChange - (centroid - pan) * (next / scale)
                        scale = next
                    }
                },
        )
        Canvas(Modifier.fillMaxSize()) {
            withTransform({
                translate(pan.x, pan.y)
                scale(scale, scale, Offset.Zero)
            }) {
                for (n in nodes) {
                    val parent = parentOf[n.id] ?: continue
                    val a = positionOf(parent)
                    val b = positionOf(n.id)
                    val from = Offset(a.x + w / 2, a.y + h)
                    val to = Offset(b.x + w / 2, b.y)
                    val mid = (from.y + to.y) / 2
                    val path = Path().apply {
                        moveTo(from.x, from.y)
                        cubicTo(from.x, mid, to.x, mid, to.x, to.y)
                    }
                    drawPath(path, Tokens.lineStrong, style = Stroke(1.3.dp.toPx()))
                }
            }
        }
        // All nodes share one transformed layer, anchored at the top-left of the viewport.
        Box(
            Modifier
                .layout { measurable, c ->
                    val p = measurable.measure(c.copy(minWidth = 0, minHeight = 0))
                    layout(p.width, p.height) { p.place(0, 0) }
                }
                .graphicsLayer {
                    transformOrigin = TransformOrigin(0f, 0f)
                    scaleX = scale
                    scaleY = scale
                    translationX = pan.x
                    translationY = pan.y
                },
        ) {
            for (n in nodes) key(n.id) {
                val node by rememberUpdatedState(n)
                NodeCard(
                    n,
                    isRoot = n.id == root.id,
                    minutes = minutesOf(n),
                    treeMinutes = treeMinutes,
                    hidden = if (n.id in collapsed) summarise(n).subgoals else 0,
                    dragging = drag?.node?.id == n.id,
                    targeted = target?.id == n.id,
                    onActions = onActions?.let { { it(n) } },
                    modifier = Modifier
                        .offset { positionOf(n.id).let { IntOffset(it.x.roundToInt(), it.y.roundToInt()) } }
                        .size(NodeW, NodeH)
                        .pointerInput(n.id) {
                            if (n.id == root.id || onMove == null) return@pointerInput
                            detectDragGesturesAfterLongPress(
                                onDragStart = { at ->
                                    val p = currentLayout.positions.getValue(n.id)
                                    haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                                    drag = Drag(node, Offset(p.x + at.x, p.y + at.y))
                                },
                                onDrag = { change, amount ->
                                    change.consume()
                                    drag = drag?.let { Drag(it.node, it.pointer + amount) }
                                },
                                onDragEnd = {
                                    drag?.let { d -> targetOf(d)?.let { onMove?.invoke(d.node, it) } }
                                    drag = null
                                },
                                onDragCancel = { drag = null },
                            )
                        }
                        .clickable { onOpen(node) },
                )
            }
            drag?.let { d ->
                Box(
                    Modifier
                        .offset { IntOffset((d.pointer.x - w / 2).roundToInt(), (d.pointer.y - h).roundToInt()) }
                        .size(NodeW, 44.dp)
                        .background(Tokens.raised.copy(alpha = 0.92f), Shape)
                        .border(1.dp, Tokens.signal, Shape)
                        .padding(horizontal = 12.dp),
                    contentAlignment = Alignment.CenterStart,
                ) { Text(d.node.name, style = Type.bodySmall.copy(color = Tokens.text), maxLines = 1, overflow = TextOverflow.Ellipsis) }
            }
        }
        if (onMove == null) return@BoxWithConstraints
        LButton("Fit", ::fit, Modifier.align(Alignment.BottomEnd).padding(16.dp))
        Label(
            if (drag != null) (target?.let { "Release to move under ${it.name}" } ?: "Drop onto another goal") else "Hold and drag to move a goal",
            Modifier.align(Alignment.BottomStart).padding(start = 16.dp, bottom = 30.dp, end = 96.dp),
        )
    }
}

private fun lerp(a: Point, b: Point, t: Float) = Point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)

@Composable
private fun NodeCard(
    node: GoalTree,
    isRoot: Boolean,
    minutes: Int?,
    treeMinutes: Int,
    hidden: Int,
    dragging: Boolean,
    targeted: Boolean,
    onActions: (() -> Unit)?,
    modifier: Modifier,
) {
    val border = if (targeted) Tokens.signal else Color.Transparent
    val ink = if (isRoot) Tokens.onSignal else Tokens.text
    val pop by animateFloatAsState(if (targeted) 1.08f else 1f, spring(dampingRatio = 0.4f), label = "target")
    Row(
        modifier
            .graphicsLayer {
                alpha = if (dragging) 0.35f else 1f
                scaleX = pop
                scaleY = pop
            }
            .card(if (isRoot) Tokens.signal else if (targeted) Tokens.line else Tokens.surface)
            .border(2.dp, border, Shape)
            .semantics { contentDescription = "Goal ${node.name}" },
    ) {
        Column(Modifier.weight(1f).fillMaxHeight().padding(start = 11.dp, top = 9.dp, bottom = 8.dp), verticalArrangement = Arrangement.SpaceBetween) {
            Text(node.name, style = Type.bodySmall.copy(color = ink, fontWeight = Type.heading.fontWeight), maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (minutes != null) {
                Box(Modifier.fillMaxWidth().height(5.dp).background(ink.copy(alpha = 0.14f), CircleShape)) {
                    if (minutes > 0 && treeMinutes > 0) Box(Modifier.fillMaxWidth(minutes.toFloat() / treeMinutes).height(5.dp).background(ink, CircleShape))
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (isRoot) Box(Modifier.size(6.dp).background(ink, CircleShape)) else StatusDot(node.status, 6.dp)
                val detail = if (hidden > 0) "+$hidden hidden" else minutes?.let(::hours) ?: plural(node.tasks.size, "task")
                Text(detail, style = Type.label.copy(fontSize = 11.5.sp, color = if (isRoot) ink.copy(alpha = 0.6f) else Tokens.text2), maxLines = 1)
            }
        }
        if (onActions != null) {
            Box(Modifier.padding(top = 4.dp, end = 4.dp).background(Tokens.raised, CircleShape)) {
                IconTap(Icons.Rounded.MoreVert, "Actions for ${node.name}", onActions, Modifier.size(38.dp), filled = false)
            }
        }
    }
}
