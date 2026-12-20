package dev.lesfric.feature.reflect.chronicle.domain

import dev.lesfric.feature.reflect.chronicle.data.Entry

/**
 * The free time around [at] between two entries: from where the one before ends to where the one
 * after starts. Null unless there is an entry on both sides.
 */
internal fun gapAt(entries: List<Entry>, at: Long, now: Long): Pair<Long, Long>? {
    var start: Long? = null
    var end: Long? = null
    for (entry in entries) {
        val from = entry.startMs()
        val to = entry.endMs(now)
        when {
            to <= at -> start = maxOf(start ?: to, to)
            from >= at -> end = minOf(end ?: from, from)
            else -> return null
        }
    }
    val a = start ?: return null
    val b = end ?: return null
    return if (b > a) a to b else null
}
