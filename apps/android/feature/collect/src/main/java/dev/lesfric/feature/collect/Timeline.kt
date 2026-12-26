package dev.lesfric.feature.collect

data class LogRow(
    val ts: Long,
    val type: String,
    val app: String = "",
    val site: String = "",
    val screen: String = "",
    val kind: String = "",
)

/**
 * The log as readable lines, oldest first. The short form leaves out housekeeping rows, and shows
 * an app once however many of its screens were opened in a row. `every` keeps each row.
 */
fun timeline(rows: List<LogRow>, every: Boolean, label: (String) -> String): List<Pair<Long, String>> {
    val out = mutableListOf<Pair<Long, String>>()
    var app: String? = null
    for (r in rows) {
        if (every) {
            val parts = listOf(r.type, r.app, r.screen.substringAfterLast('.'), r.site, r.kind)
            out += r.ts to parts.filter { it.isNotEmpty() }.joinToString("  ")
            continue
        }
        val text = when (r.type) {
            "open" -> if (r.app == app) null else label(r.app).also { app = r.app }
            "site" -> if (r.site.isEmpty()) null else "${label(r.app)} · ${r.site}"
            "off" -> "— incognito, not recorded —".also { app = null }
            "screen_off" -> "— screen off —".also { app = null }
            "shutdown" -> "— shut down —".also { app = null }
            "call_start" -> "Call started (${r.kind})"
            "call_end" -> "Call ended"
            "tracker_start" -> "— tracking started —"
            "tracker_stop" -> "— tracking stopped —"
            else -> null
        }
        if (text != null) out += r.ts to text
    }
    return out
}
