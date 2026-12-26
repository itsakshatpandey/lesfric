package dev.lesfric.feature.collect

private val hostPattern = Regex("""[a-z0-9-]+(\.[a-z0-9-]+)+""")

/** The site in an address bar's text, or null if it holds no web address. The path is dropped. */
fun siteOf(address: String?): String? {
    val text = address?.trim()?.lowercase() ?: return null
    if (text.any { it.isWhitespace() }) return null
    val scheme = text.substringBefore("://", "https")
    if (scheme != "http" && scheme != "https") return null
    val host = text.substringAfter("://")
        .substringBefore('/').substringBefore('?').substringBefore('#')
        .substringAfterLast('@').substringBefore(':')
        .removePrefix("www.")
    return host.takeIf { hostPattern.matches(it) }
}
