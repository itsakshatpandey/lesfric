package dev.lesfric.feature.reach

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.foundation.layout.fillMaxWidth
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.SearchChoice
import dev.lesfric.core.ui.Tabs
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import kotlinx.serialization.json.JsonPrimitive
import androidx.compose.ui.unit.dp
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull

private fun options(values: List<String>, any: String) = listOf("" to any) + values.map { it to it }

private class Found(val list: List<JobHead>, val counts: Map<String, Int>, val skills: List<String>)

@Composable
internal fun FindTab(
    reach: Reach,
    header: @Composable () -> Unit,
    state: LazyListState,
    filters: Filters,
    set: (Filters) -> Unit,
    open: (String) -> Unit,
) {
    val revision by reach.repo.revision.collectAsState()
    val jobs = load(Unit, revision) { reach.repo.jobs() }
    val skills = load(Unit, revision) { reach.repo.skills() }
    val status = load(Unit, revision) { reach.repo.state() }
    val settings = load(Unit, revision) { reach.repo.settings() }
    var filtering by rememberSaveable { mutableStateOf(false) }
    var skipped by remember { mutableStateOf<Pair<JobHead, String>?>(null) }

    val all = remember(skills.data) { states(skills.data) }
    val unknownPay = settings.data?.get("unknownPay")?.jsonPrimitive?.booleanOrNull
    val minPay = settings.data?.get("minSalaryLakh")?.jsonPrimitive?.doubleOrNull ?: 20.0
    val found = remember(jobs.data, filters, all, unknownPay, minPay) {
        // The settings say whether unknown pay is worth showing at all.
        val f = if (unknownPay == false) filters.copy(hideUnknownPay = true) else filters
        val every = jobs.data.orEmpty()
        Found(
            every.filter { passes(it, f, all) }.sortedWith(if (f.sort == "best") byBest(minPay) else byNewest(minPay)),
            WHERE.associateWith { where -> every.count { passes(it, f.copy(where = where), all) } },
            every.flatMap { job -> job.allAsks.orEmpty().flatMap { it.any } }.distinct().sorted(),
        )
    }
    val ready = status.data?.profileReady == true
    val waiting = status.data?.ai?.waiting ?: 0
    var comparing by rememberSaveable { mutableStateOf(false) }
    val groups = remember(found, filters.sort) {
        if (filters.sort == "best") listOf("Best match first" to found.list).filter { it.second.isNotEmpty() } else byAge(found.list)
    }
    val move = { job: JobHead, stage: String, reason: String? ->
        val fields = buildMap {
            put("stage", JsonPrimitive(stage))
            if (reason != null) put("skipReason", JsonPrimitive(reason))
        }
        reach.repo.patchJobSoon(job.id, "${job.title}, ${job.companyName}", fields)
    }

    Page(header, state) {
        item(key = "filters") {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Overview(reach, jobs.data, status.data, status.error)
                Tabs(WHERE, filters.where, { set(filters.copy(where = it)) }, counts = found.counts)
                LTextField("Search title, company or place", filters.q, { set(filters.copy(q = it)) })
                Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    TextLink(
                        (if (filtering) "Hide filters" else "Filters") + if (filters.set > 0) " (${filters.set})" else "",
                        { filtering = !filtering },
                    )
                    if (filters != Filters(where = filters.where)) TextLink("Clear", { set(Filters(where = filters.where)) })
                }
                if (filtering) Filtering(filters, found.skills, set)
                ErrorNote(jobs.error ?: skills.error)
                skipped?.let { (job, reason) ->
                    Panel {
                        Text("Removed ${job.title} at ${job.companyName}", style = Type.body)
                        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                            TextLink("Undo", {
                                move(job, job.stage, null)
                                skipped = null
                            })
                            val company = job.companyId
                            if (reason == "Not this company" && company != null) TextLink("Stop checking ${job.companyName}", {
                                reach.repo.patchCompanySoon(company, job.companyName, mapOf("enabled" to JsonPrimitive(false)))
                                skipped = null
                            })
                        }
                    }
                }
                if (ready && waiting > 0) Panel {
                    Text("${plural(waiting, "job")} not compared with your resume yet", style = Type.body.copy(fontWeight = Type.strong))
                    Quiet("One copy and paste with ChatGPT does up to 20.")
                    LButton("Compare", { comparing = true }, Modifier.fillMaxWidth())
                }
                if (found.list.isEmpty()) Quiet(
                    when {
                        jobs.data == null -> if (jobs.error == null) "Loading jobs…" else ""
                        jobs.data.orEmpty().isEmpty() -> "No jobs yet. Press Check now; the first look at every company takes a few hours."
                        filters.where == "Saved" -> "Nothing saved yet. Press Save on a job to keep it here."
                        else -> "Nothing matches. Try another tab, or fewer filters."
                    },
                )
            }
        }
        groups.forEach { (name, list) ->
            item(key = "group:$name") { Text(name, style = Type.bodySmall.copy(fontWeight = Type.strong)) }
            items(list, key = { it.id }) { job ->
                val saved = job.stage == "shortlisted"
                JobCard(job, all, ready, open = { open(job.id) }, save = { move(job, if (saved) "new" else "shortlisted", null) }, skip = {
                    move(job, "skipped", it)
                    skipped = job to it
                })
            }
        }
        item(key = "credit") { Quiet("Some jobs come from the career-ops Map (career-ops.org), an open index of companies’ own postings.") }
    }
    if (comparing) CompareSheet(reach) { comparing = false }
}

/** What is new, and when Reach last looked. */
@Composable
private fun Overview(reach: Reach, jobs: List<JobHead>?, state: ReachState?, error: String?) {
    val check = rememberAction()
    var details by rememberSaveable { mutableStateOf(false) }
    ErrorNote(error ?: check.error)
    if (state == null) return
    val checking = state.checking || check.busy
    val open = remember(jobs) { jobs.orEmpty().filter { passes(it, Filters(), emptyMap()) } }
    val ages = remember(open) { byAge(open).toMap() }
    val today = ages["Last 24 hours"].orEmpty().size
    val week = today + ages["This week"].orEmpty().size
    Column(
        Modifier.fillMaxWidth().background(Tokens.tint, RoundedCornerShape(Tokens.radius)).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        val ink = Type.bodySmall.copy(color = Tokens.onTint)
        Text(
            when {
                jobs == null -> "Looking at your jobs…"
                today > 0 -> "${plural(today, "new job")} in the last 24 hours"
                else -> "${plural(week, "new job")} this week"
            },
            style = Type.heading.copy(color = Tokens.onTint, fontSize = Type.heading.fontSize * 1.2f),
        )
        Text(
            listOfNotNull(
                "$week this week".takeIf { today > 0 },
                "${open.size} open for you, ${open.count { it.top }} at top companies",
                if (checking) "Checking now, this can take a few minutes" else state.lastCheckAt?.let { "Checked ${ago(it)}" } ?: "Not checked yet",
            ).joinToString(" · "),
            style = ink,
        )
        if (details) {
            state.lastSummary?.let { Text("${plural(it.added, "job")} added by the last check", style = ink) }
            state.firstLook?.let { Text("${it.read} of ${it.total} companies read so far", style = ink) }
            state.notes.forEach { Text(it, style = ink) }
            if (state.failing > 0) Text("${plural(state.failing, "company", "companies")} couldn’t be read; see Companies", style = ink)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            LButton(if (checking) "Checking…" else "Check now", { check.run { reach.repo.check() } }, variant = Variant.Primary, enabled = !checking)
            TextLink(if (details) "Hide details" else "Details", { details = !details })
        }
    }
}

@Composable
private fun Filtering(f: Filters, skills: List<String>, set: (Filters) -> Unit) {
    Panel {
        Choice("Role", options(ROLES, "Any role"), f.role) { set(f.copy(role = it)) }
        Choice("City", options(CITIES.map { it.first }, "Any city"), f.city) { set(f.copy(city = it)) }
        Choice("Company", listOf("" to "Any company") + GROUPS.map { g -> g to g.replaceFirstChar { it.uppercase() } }, f.group) {
            set(f.copy(group = it))
        }
        Choice("Source", listOf("" to "Any source") + SOURCES.toList(), f.source) { set(f.copy(source = it)) }
        Choice("Pays at least", listOf("" to "Any pay") + listOf("20", "30", "40", "60").map { it to "₹$it L" }, f.pay) {
            set(f.copy(pay = it))
        }
        Choice("Order", listOf("" to "Newest first", "best" to "Best match first"), f.sort) { set(f.copy(sort = it)) }
        Choice("Posted", listOf("" to "Any time", "1" to "Last 24 hours", "3" to "Last 3 days", "7" to "Past week", "14" to "Past 2 weeks"), f.posted) {
            set(f.copy(posted = it))
        }
        Choice("Experience", listOf("" to "Any experience", "0" to "Freshers (0 years)", "1" to "Up to 1 year", "2" to "Up to 2 years", "3" to "Up to 3 years", "none" to "Not stated"), f.exp) {
            set(f.copy(exp = it))
        }
        Choice("Compared", listOf("" to "Any result", "strong" to "Strong match", "good" to "Good match", "weak" to "Weak match"), f.fit) { set(f.copy(fit = it)) }
        Choice("Missing skills", listOf("" to "Any", "0" to "None", "1" to "At most 1", "2" to "At most 2"), f.missing) {
            set(f.copy(missing = it))
        }
        SearchChoice("Asks for", options(skills, "Any skill"), f.skill) { set(f.copy(skill = it)) }
        Toggle("Freshers only", f.freshers) { set(f.copy(freshers = it)) }
        Toggle("Hide unknown pay", f.hideUnknownPay) { set(f.copy(hideUnknownPay = it)) }
        Toggle("Show ruled out", f.out) { set(f.copy(out = it)) }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun JobCard(
    job: JobHead,
    all: Map<String, SkillState>,
    ready: Boolean,
    open: () -> Unit,
    save: () -> Unit,
    skip: (String) -> Unit,
) {
    var skipping by rememberSaveable { mutableStateOf(false) }
    val saved = job.stage == "shortlisted"
    Panel(Modifier.clickable(onClick = open)) {
        Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Monogram(job.companyName)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Quiet(job.companyName + job.yc?.let { " · YC ${it.batch}" }.orEmpty())
                Text(job.title, style = Type.name)
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            VerdictBadge(job)
            if (job.top) TopBadge()
        }
        Facts(job, payShort(job))
        Quiet(
            listOfNotNull(
                if (job.verdict == "out") job.reasons.joinToString(" · ") else skillLine(job, all, ready),
                "Jobs by Adzuna".takeIf { job.origin == "adzuna" },
                "Resume ready".takeIf { job.hasResume },
                "Posting closed".takeIf { job.closedAt != null },
            ).joinToString(" · "),
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            LButton(if (saved) "Saved ✓" else "Save", save, Modifier.weight(1f))
            LButton("Not for me", { skipping = !skipping }, Modifier.weight(1f), variant = Variant.Ghost)
        }
        if (skipping) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SKIP_REASONS.forEach { reason -> LButton(reason, { skip(reason) }) }
        }
    }
}
