package dev.lesfric.feature.reflect.commit.domain

/** Top-left position of a node, in the same units as the sizes passed to [layoutTree]. */
data class Point(val x: Float, val y: Float)

class TreeLayout(val positions: Map<String, Point>, val width: Float, val height: Float)

/**
 * Tidy top-down layout. Each subtree is laid out on its own, siblings are packed as close
 * as their outlines allow, and a parent sits centred over its first and last child.
 */
fun layoutTree(
    root: GoalTree,
    collapsed: Set<String>,
    nodeW: Float,
    nodeH: Float,
    gapX: Float,
    gapY: Float,
): TreeLayout {
    class Sub(val x: MutableMap<String, Float>, val left: MutableList<Float>, val right: MutableList<Float>)

    val step = nodeW + gapX
    val depthOf = mutableMapOf<String, Int>()

    fun place(node: GoalTree, depth: Int): Sub {
        depthOf[node.id] = depth
        val children = if (node.id in collapsed) emptyList() else node.children
        if (children.isEmpty()) return Sub(mutableMapOf(node.id to 0f), mutableListOf(0f), mutableListOf(0f))

        val merged = Sub(mutableMapOf(), mutableListOf(), mutableListOf())
        val childX = mutableListOf<Float>()
        for (child in children) {
            val sub = place(child, depth + 1)
            var shift = 0f
            if (merged.right.isNotEmpty()) {
                shift = Float.NEGATIVE_INFINITY
                for (d in 0 until minOf(merged.right.size, sub.left.size)) {
                    shift = maxOf(shift, merged.right[d] + step - sub.left[d])
                }
            }
            sub.x.forEach { (id, x) -> merged.x[id] = x + shift }
            for (d in sub.left.indices) {
                if (d < merged.left.size) {
                    merged.left[d] = minOf(merged.left[d], sub.left[d] + shift)
                    merged.right[d] = maxOf(merged.right[d], sub.right[d] + shift)
                } else {
                    merged.left += sub.left[d] + shift
                    merged.right += sub.right[d] + shift
                }
            }
            childX += merged.x.getValue(child.id)
        }
        val mid = (childX.first() + childX.last()) / 2
        merged.x[node.id] = mid
        merged.left.add(0, mid)
        merged.right.add(0, mid)
        return merged
    }

    val all = place(root, 0)
    val minX = all.left.min()
    val positions = all.x.mapValues { (id, x) -> Point(x - minX, depthOf.getValue(id) * (nodeH + gapY)) }
    return TreeLayout(positions, all.right.max() - minX + nodeW, all.left.size * (nodeH + gapY) - gapY)
}

/** How many levels a tree shows before its branches start out collapsed, the root being the first. */
private const val OPEN_DEPTH = 5

/**
 * The goals whose branches are collapsed: by default those on the last open level or deeper,
 * except where the user has [toggled] one.
 */
fun collapsedIds(root: GoalTree, toggled: Set<String>): Set<String> {
    val out = mutableSetOf<String>()
    fun visit(node: GoalTree, depth: Int) {
        val byDefault = depth >= OPEN_DEPTH && node.children.isNotEmpty()
        if (byDefault != (node.id in toggled)) out += node.id
        node.children.forEach { visit(it, depth + 1) }
    }
    visit(root, 1)
    return out
}
