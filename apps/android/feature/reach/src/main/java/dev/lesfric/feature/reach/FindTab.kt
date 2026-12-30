package dev.lesfric.feature.reach

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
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
    val move = { job: JobHead, stage: String, reason: String? ->
        val fields = buildMap {
            put("stage", JsonPrimitive(stage))
            if (reason != null) put("skipReason", JsonPrimitive(reason))
        }
        reach.repo.patchJobSoon(job.id, "${job.title}, ${job.companyName}", fields)
    }

    Page(header, state) {
        item(key = "filters") {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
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
                        Text("Skipped ${job.title} at ${job.companyName}", style = Type.body)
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
                Quiet(
                    when {
                        jobs.data == null -> if (jobs.error == null) "Loading jobs…" else ""
                        found.list.isNotEmpty() -> plural(found.list.size, "job")
                        jobs.data.orEmpty().isNotEmpty() -> "Nothing matches these filters."
                        else -> "No jobs yet. Press Check now; the first look at every company takes a few hours."
                    },
                )
            }
        }
        items(found.list, key = { it.id }) { job ->
            JobCard(job, all, ready, open = { open(job.id) }, shortlist = { move(job, "shortlisted", null) }, skip = {
                move(job, "skipped", it)
                skipped = job to it
            })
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
        Choice("Posted", listOf("" to "Any time", "7" to "Past week", "14" to "Past 2 weeks", "30" to "Past month", "90" to "Past 3 months"), f.posted) {
            set(f.copy(posted = it))
        }
        Choice("Experience", listOf("" to "Any experience", "0" to "Freshers (0 years)", "1" to "Up to 1 year", "2" to "Up to 2 years", "3" to "Up to 3 years", "none" to "Not stated"), f.exp) {
            set(f.copy(exp = it))
        }
        Choice("Fit", listOf("" to "Any fit", "strong" to "Strong", "good" to "Good", "weak" to "Weak"), f.fit) { set(f.copy(fit = it)) }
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
    shortlist: () -> Unit,
    skip: (String) -> Unit,
) {
    var skipping by rememberSaveable { mutableStateOf(false) }
    Panel(Modifier.clickable(onClick = open)) {
        Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(Modifier.weight(1f)) {
                Text(job.title, style = Type.name)
                Quiet("${job.companyName} · ${job.location.ifEmpty { "Place not given" }} · ${if (job.postedAt != null) "posted" else "seen"} ${ago(dateOf(job))}")
            }
            job.fit?.let { Tag("${it.level} fit", strong = it.level == "strong") }
        }
        if (job.reasons.isNotEmpty()) Text(job.reasons.joinToString(" · "), style = Type.body)
        Quiet(skillLine(job, all, ready))
        job.yc?.let { Quiet("YC ${it.batch} · ${it.oneLiner}") }
        Quiet(
            listOfNotNull(
                payText(job), PLACE[job.place],
                if (job.origin == "adzuna") "Jobs by Adzuna" else "via ${SOURCES[job.origin] ?: job.origin}",
                "maybe".takeIf { job.verdict == "maybe" },
                "resume ready".takeIf { job.hasResume },
                "posting closed".takeIf { job.closedAt != null },
            ).joinToString(" · "),
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            if (job.stage == "shortlisted") Tag("Shortlisted", strong = true) else LButton("Shortlist", shortlist)
            LButton("Skip", { skipping = !skipping }, variant = Variant.Ghost)
        }
        if (skipping) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SKIP_REASONS.forEach { reason -> LButton(reason, { skip(reason) }) }
        }
    }
}
