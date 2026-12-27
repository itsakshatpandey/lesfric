package dev.lesfric.feature.collect

/** Sites and apps that pull attention whether or not a rule says so. Keep in step with the server's. */
private val pullsAttention = Regex(
    "instagram|reddit|youtube|facebook|linkedin|snapchat|tiktok|musically|twitter|^x\\.com$|netflix|primevideo|hotstar|twitch|9gag|pinterest|threads",
    RegexOption.IGNORE_CASE,
)

/** Whether what is in front is a distraction, going by the server's list for this stretch first. */
fun distracting(pkg: String, site: String?, label: String, known: List<Distraction>): Boolean =
    known.firstOrNull { it.label.equals(site ?: label, ignoreCase = true) }?.counted
        ?: pullsAttention.containsMatchIn(site ?: pkg)

/**
 * Says when to ask "back to it?": after [after] on a distraction while something is being timed,
 * and then not again for [again].
 */
class Drift(private val after: Long = 3 * 60_000L, private val again: Long = 10 * 60_000L) {
    private var since: Long? = null
    private var quietUntil = 0L

    fun tick(distracted: Boolean, now: Long): Boolean {
        if (!distracted) {
            since = null
            return false
        }
        val from = since ?: now.also { since = it }
        if (now < quietUntil || now - from < after) return false
        quietUntil = now + again
        return true
    }

    fun quiet(now: Long, forMs: Long) {
        quietUntil = now + forMs
        since = null
    }

    fun reset() {
        since = null
    }
}
