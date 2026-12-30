package dev.lesfric.feature.reach

import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToInt
import kotlinx.serialization.Serializable

// The same rules as apps/web/src/modules/reach/domain.

enum class SkillState(val label: String) { Resume("on your resume"), Known("you know it"), Learning("learning"), Missing("missing") }

fun states(skills: Skills?): Map<String, SkillState> =
    skills?.skillSet.orEmpty().associate { it.name to if (it.level == "know") SkillState.Known else SkillState.Learning } +
        skills?.onResume.orEmpty().associateWith { SkillState.Resume }

fun Map<String, SkillState>.of(name: String) = this[name] ?: SkillState.Missing

/** An ask that several skills meet takes the best of them. */
fun Map<String, SkillState>.of(ask: Ask) = ask.any.minOfOrNull { of(it) } ?: SkillState.Missing

val SkillState.isGap get() = this == SkillState.Learning || this == SkillState.Missing

val Ask.label get() = any.joinToString(" or ")

/** The job's asks, with what a comparison added, which counts as required. */
val JobHead.allAsks: List<Ask>?
    get() {
        val extra = fit?.otherSkills.orEmpty()
        if (asks == null && extra.isEmpty()) return null
        val have = asks.orEmpty().flatMap { it.any }.map { it.lowercase() }.toSet()
        return asks.orEmpty() + extra.filter { it.lowercase() !in have }.map { Ask(listOf(it), "must") }
    }

class Gaps(val missing: List<Ask>, val required: Int)

/** Required skills the user doesn't have, or null when the posting names none. */
fun gaps(job: JobHead, all: Map<String, SkillState>): Gaps? {
    val asks = job.allAsks
    if (asks.isNullOrEmpty()) return null
    val must = asks.filter { it.need == "must" }
    return Gaps(must.filter { all.of(it).isGap }, must.size)
}

fun skillLine(job: JobHead, all: Map<String, SkillState>, ready: Boolean): String {
    if (!ready) return "Add your resume to see gaps"
    val found = gaps(job, all) ?: return "No skills named in the posting"
    val names = found.missing.map { it.label }
    if (names.isNotEmpty()) {
        val more = if (names.size > 3) ", +${names.size - 3}" else ""
        return "Missing ${names.size}: ${names.take(3).joinToString(", ")}$more"
    }
    return if (found.required > 0) "Has everything it asks for" else "No skills are required by name"
}

val WHERE = listOf("For you", "Top companies", "Remote", "Startups", "All", "Saved")
val ROLES = listOf("Backend", "Frontend", "Full stack", "AI and ML", "Data", "Quant", "Infrastructure", "Other")

private val ROLE_RULES = listOf(
    "Quant" to "quant|trading|strateg",
    "AI and ML" to "machine learning|\\bml\\b|\\bai\\b|deep learning|llm|data scien|research engineer",
    "Full stack" to "full.?stack",
    "Frontend" to "front.?end|\\bui\\b|react|web developer|android|\\bios\\b|mobile",
    "Data" to "\\bdata\\b|analytics",
    "Infrastructure" to "infrastructure|platform|devops|\\bsre\\b|reliability|cloud|systems? engineer|kernel|network",
    "Backend" to "back.?end|server|\\bapi\\b|java|golang|python|\\bc\\+\\+",
).map { (role, rule) -> role to Regex(rule, RegexOption.IGNORE_CASE) }

fun roleType(title: String) = ROLE_RULES.firstOrNull { it.second.containsMatchIn(title) }?.first ?: "Other"

val CITIES = listOf(
    "Bengaluru" to "bengaluru|bangalore", "Hyderabad" to "hyderabad", "Pune" to "pune", "Gurugram" to "gurugram|gurgaon",
    "Noida" to "noida", "Mumbai" to "mumbai", "Chennai" to "chennai", "Delhi" to "delhi",
).map { (city, rule) -> city to Regex(rule, RegexOption.IGNORE_CASE) }

val SOURCES = mapOf(
    "feed" to "Company site", "yc" to "Y Combinator", "himalayas" to "Himalayas", "remoteok" to "Remote OK",
    "remotive" to "Remotive", "jobicy" to "Jobicy", "wwr" to "We Work Remotely", "hackernews" to "Hacker News",
    "adzuna" to "Jobs by Adzuna", "map" to "career-ops Map", "link" to "Added by you", "mail" to "LinkedIn mail",
)

val PLACE = mapOf(
    "india" to "India", "remote_ok" to "Remote, open to India", "remote_unclear" to "Remote, may not allow India",
    "abroad" to "Outside India", "restricted" to "Not open to India",
)

val GROUPS = listOf("product", "quant", "startup", "services", "other")

val STAGES = linkedMapOf(
    "new" to "New", "shortlisted" to "Saved", "skipped" to "Skipped", "applied" to "Applied",
    "test" to "Test", "interview" to "Interview", "offer" to "Offer", "rejected" to "Rejected",
)
fun stageName(stage: String) = STAGES[stage] ?: stage

val SKIP_REASONS = listOf("Too senior", "Wrong role", "Place", "Pay", "Not this company")

/** The description reads like a role for experienced people, though it names no number of years. */
fun readsSenior(job: JobHead) = job.reasons.any { it.contains("experienced people", ignoreCase = true) }

enum class Tone { Good, Fair, Doubt }

/** How suitable it looks, in words that need no explaining. */
fun verdictOf(job: JobHead): Pair<String, Tone> = when {
    job.verdict == "out" -> "Ruled out" to Tone.Doubt
    job.fit?.level == "strong" -> "Strong match" to Tone.Good
    job.fit?.level == "good" -> "Good match" to Tone.Good
    job.fit?.level == "weak" -> "Weak match" to Tone.Doubt
    readsSenior(job) -> "Might be senior" to Tone.Doubt
    job.verdict == "match" -> "Good match" to Tone.Good
    else -> "Worth a look" to Tone.Fair
}

fun placeText(job: JobHead): String {
    val city = job.location.trimStart(',', ' ')
    val place = PLACE[job.place] ?: job.place
    return if (job.place == "india") city.ifEmpty { "India" } else if (city.isEmpty()) place else "$city · $place"
}

fun experienceText(job: JobHead) = when (val years = yearsAsked(job)) {
    null -> "Experience not stated"
    0 -> "Open to freshers"
    else -> "$years+ years"
}

/** The same as payText without where the figure comes from; null when nothing is known. */
fun payShort(job: JobHead): String? = job.salary?.shown
    ?: job.payLakh?.let { "${if (job.payBasis == "likely") "Likely above" else "Around"} ₹${lakh(it)} L a year" }

/** The list under headings a person thinks in. Expects the newest first. */
fun byAge(jobs: List<JobHead>, now: Instant = Instant.now()): List<Pair<String, List<JobHead>>> {
    fun days(job: JobHead) = Duration.between(Instant.parse(dateOf(job)), now).seconds / 86_400.0
    return listOf(
        "Last 24 hours" to jobs.filter { days(it) < 1 },
        "This week" to jobs.filter { days(it) >= 1 && days(it) < 7 },
        "Earlier" to jobs.filter { days(it) >= 7 },
    ).filter { it.second.isNotEmpty() }
}

fun inWhere(job: JobHead, where: String) = when (where) {
    "For you" -> !readsSenior(job) && job.fit?.level != "weak"
    "Top companies" -> job.top
    "Startups" -> job.origin == "yc" || "yc" in job.alsoOn || job.yc != null || job.group == "startup"
    "Saved" -> job.stage == "shortlisted"
    "Remote" -> job.place == "remote_ok" || job.place == "remote_unclear"
    else -> true
}

/** What the job pays, in lakh a year: its own figure, else what the company is known to pay. */
fun payOf(job: JobHead) = job.salary?.lakhMax ?: job.payLakh

fun lakh(value: Double) = if (value == value.roundToInt().toDouble()) "${value.roundToInt()}" else "$value"

fun companyPay(payLakh: Double?, basis: String, note: String?): String {
    val figure = payLakh?.let(::lakh) ?: return "Pay not known"
    return when (basis) {
        "likely" -> "Probably above ₹$figure L (our guess)"
        "yours" -> "₹$figure L (your figure)"
        else -> "₹$figure L, ${note ?: "reported for the company"}"
    }
}

fun payText(job: JobHead) = job.salary?.shown ?: companyPay(job.payLakh, job.payBasis, job.payNote)

@Serializable
data class Filters(
    val where: String = "For you",
    val q: String = "",
    val role: String = "",
    val city: String = "",
    val group: String = "",
    val source: String = "",
    val pay: String = "",
    val hideUnknownPay: Boolean = false,
    val fit: String = "",
    val missing: String = "",
    val skill: String = "",
    /** Most years a job may ask for, or "none" for jobs that don't say. */
    val exp: String = "",
    /** Posted within this many days, or empty for any time. */
    val posted: String = "",
    /** Empty is newest first, "best" the better matches first. */
    val sort: String = "",
    val freshers: Boolean = false,
    val out: Boolean = false,
) {
    /** How many of those behind the Filters button are set. */
    val set
        get() = listOf(role, city, group, source, pay, fit, missing, skill, exp, posted, sort).count { it.isNotEmpty() } +
            listOf(hideUnknownPay, freshers, out).count { it }
}

private val FRESH = Regex("fresher|batch|asks for 0", RegexOption.IGNORE_CASE)
private val SPACES = Regex("\\s+")

private val ZERO_YEARS = Regex("open to freshers|^\\d{4} batch", RegexOption.IGNORE_CASE)
private val YEARS_ASKED = Regex("(?:asks for|mentions both) (\\d+)", RegexOption.IGNORE_CASE)
private val TOO_SENIOR = Regex("asks for \\d+\\+", RegexOption.IGNORE_CASE)

/** The fewest years the posting asks for, going by why it was judged; null if that says nothing. */
fun yearsAsked(job: JobHead): Int? {
    for (reason in job.reasons) {
        if (ZERO_YEARS.containsMatchIn(reason)) return 0
        YEARS_ASKED.find(reason)?.let { return it.groupValues[1].toInt() }
    }
    return null
}

private fun experienceFits(job: JobHead, exp: String): Boolean {
    if (exp.isEmpty()) return true
    val years = yearsAsked(job)
    return if (exp == "none") years == null else years != null && years <= (exp.toIntOrNull() ?: return true)
}

/** When it was posted, or when Reach first saw it if the source gives no date. */
fun dateOf(job: JobHead) = job.postedAt ?: job.firstSeenAt

private fun within(job: JobHead, days: String, now: Instant): Boolean {
    val most = days.toLongOrNull() ?: return true
    val posted = runCatching { Instant.parse(dateOf(job)) }.getOrNull() ?: return true
    return Duration.between(posted, now).seconds <= most * 86_400
}

fun passes(job: JobHead, f: Filters, all: Map<String, SkillState>, now: Instant = Instant.now()): Boolean {
    if (job.stage != "new" && job.stage != "shortlisted") return false
    val shortlisted = job.stage == "shortlisted"
    if (job.closedAt != null && !shortlisted) return false
    // Ruled out only for asking too many years, so choosing that many shows it.
    val wanted = f.exp.isNotEmpty() && job.reasons.firstOrNull()?.let { TOO_SENIOR.containsMatchIn(it) } == true
    if (job.verdict == "out" && !f.out && !wanted && !shortlisted) return false
    if (!experienceFits(job, f.exp)) return false
    if (!within(job, f.posted, now)) return false
    if (!inWhere(job, f.where)) return false
    if (f.q.isNotBlank()) {
        val text = "${job.title} ${job.companyName} ${job.location}".lowercase()
        if (!f.q.lowercase().split(SPACES).all { it in text }) return false
    }
    if (f.role.isNotEmpty() && roleType(job.title) != f.role) return false
    if (f.city.isNotEmpty() && CITIES.firstOrNull { it.first == f.city }?.second?.containsMatchIn(job.location) != true) return false
    if (f.group.isNotEmpty() && job.group != f.group) return false
    if (f.source.isNotEmpty() && job.origin != f.source) return false
    val pay = payOf(job)
    val least = f.pay.toDoubleOrNull()
    if (least != null && pay != null) {
        val guessed = job.salary == null && job.payBasis == "likely"
        if (if (guessed) least > 20 else pay < least) return false
    }
    if (f.hideUnknownPay && pay == null) return false
    if (f.fit.isNotEmpty() && job.fit?.level != f.fit) return false
    f.missing.toIntOrNull()?.let { most ->
        val found = gaps(job, all) ?: return false
        if (found.missing.size > most) return false
    }
    if (f.skill.isNotEmpty() && job.allAsks?.any { f.skill in it.any } != true) return false
    return !f.freshers || job.reasons.any { FRESH.containsMatchIn(it) }
}

/** Matches first, then the better fit, then known good pay, then the newest. */
fun byBest(minPay: Double): Comparator<JobHead> =
    compareBy<JobHead> {
        when {
            it.verdict == "match" -> 0
            it.verdict == "out" -> 3
            it.reasons.any { r -> r.startsWith("Description not read") } -> 2
            else -> 1
        }
    }
        .thenBy { when (it.fit?.level) { "strong" -> 0; "good" -> 1; "weak" -> 3; else -> 2 } }
        .thenBy { if ((payOf(it) ?: 0.0) >= minPay && it.payBasis != "unknown") 0 else 1 }
        .thenByDescending { it.firstSeenAt }

/** By the day it was posted, newest first; within a day, top companies, then the better match. */
fun byNewest(minPay: Double): Comparator<JobHead> = compareByDescending<JobHead> { dateOf(it).take(10) }
    .thenByDescending { it.top }.then(byBest(minPay))

val APPLIED_STAGES = setOf("applied", "test", "interview", "offer", "rejected")

/** Sent, whatever came of it. A skipped role that was applied to still counts. */
fun applied(jobs: List<JobHead>) = jobs.filter { it.appliedAt != null || it.stage in APPLIED_STAGES }

fun replied(job: JobHead) = job.stage in setOf("test", "interview", "offer", "rejected")

fun due(jobs: List<JobHead>, now: Instant = Instant.now()) =
    jobs.filter { job -> job.stage == "applied" && job.followUpAt?.let { Instant.parse(it) <= now } == true }

class Rate(val key: String, val replies: Int, val of: Int)

/** Only groups big enough to mean something, always with the counts. */
fun replyRates(jobs: List<JobHead>): List<Pair<String, List<Rate>>> {
    val sent = applied(jobs)
    fun rates(keyOf: (JobHead) -> String) = sent.groupBy(keyOf).filterValues { it.size >= 5 }
        .map { (key, list) -> Rate(key, list.count(::replied), list.size) }
    return listOf("by source" to rates { SOURCES[it.origin] ?: it.origin }, "by role" to rates { roleType(it.title) })
        .filter { it.second.isNotEmpty() }
}

class Demand(val name: String) {
    var asked = 0
    var missing = 0
    var plus = 0
    var onlyGap = 0
}

class Demands(val total: Int, val skills: Map<String, Demand>)

/** What the suitable jobs of the last 90 days ask for. */
fun demand(jobs: List<JobHead>, all: Map<String, SkillState>, now: Instant = Instant.now()): Demands {
    val since = now.minusSeconds(90 * 86_400L)
    val suitable = jobs.filter { it.verdict != "out" && Instant.parse(it.lastSeenAt) >= since }
    val skills = LinkedHashMap<String, Demand>()
    fun of(name: String) = skills.getOrPut(name) { Demand(name) }
    for (job in suitable) {
        val asks = job.allAsks.orEmpty()
        val asked = LinkedHashSet<String>()
        val missing = HashSet<String>()
        val plus = HashSet<String>()
        val open = asks.filter { it.need == "must" && all.of(it).isGap }
        for (ask in asks) {
            // "Go or Rust" is lacking only when neither is known, and then it counts for both.
            val lacking = all.of(ask).isGap
            for (name in ask.any) {
                asked += name
                if (lacking && ask.need == "must") missing += name
                if (lacking && ask.need == "plus") plus += name
            }
        }
        asked.forEach { of(it).asked++ }
        missing.forEach { of(it).missing++ }
        plus.filter { it !in missing }.forEach { of(it).plus++ }
        open.singleOrNull()?.any?.forEach { of(it).onlyGap++ }
    }
    return Demands(suitable.size, skills)
}

fun learnNext(skills: Map<String, Demand>) = skills.values.filter { it.missing > 0 }
    .sortedWith(compareByDescending<Demand> { it.missing }.thenByDescending { it.plus }).take(5)

fun ago(iso: String, now: Instant = Instant.now()): String {
    val minutes = maxOf(0, (now.epochSecond - Instant.parse(iso).epochSecond + 30) / 60)
    if (minutes < 1) return "just now"
    if (minutes < 60) return "$minutes min ago"
    val hours = (minutes / 60.0).roundToInt()
    if (hours < 24) return "$hours h ago"
    val days = (hours / 24.0).roundToInt()
    if (days < 60) return "$days ${if (days == 1) "day" else "days"} ago"
    return "${(days / 30.0).roundToInt()} months ago"
}

private val DAY = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH)
fun day(iso: String): String = DAY.format(Instant.parse(iso).atZone(ZoneId.systemDefault()))

fun plural(n: Int, one: String, many: String = "${one}s") = "$n ${if (n == 1) one else many}"

/** One point to a line. Lines keep the ids of the points that were there before. */
fun bulletsOf(text: String, before: List<Bullet>): List<Bullet> =
    text.split('\n').map { it.trim() }.filter { it.isNotEmpty() }.take(12)
        .mapIndexed { i, line -> Bullet(before.getOrNull(i)?.id ?: java.util.UUID.randomUUID().toString(), line) }
