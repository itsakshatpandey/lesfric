package dev.lesfric.feature.reach

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Segmented
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import java.time.Instant
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.intOrNull

/** The resume that went out for one role, read when asked for. */
@Composable
private fun Sent(reach: Reach, id: String) {
    val job = load(id) { reach.repo.job(id) }
    ErrorNote(job.error)
    val data = job.data ?: return
    data.resume?.let { ResumeText(it) } ?: Quiet("No resume was saved.")
}

@Composable
private fun Role(reach: Reach, job: JobHead, open: (String) -> Unit) {
    var sent by rememberSaveable(job.id) { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(Modifier.weight(1f).clickable { open(job.id) }) {
                Text(job.title, style = Type.body.copy(fontWeight = Type.heading.fontWeight))
                Quiet(job.companyName + (job.appliedAt?.let { " · ${day(it)}" } ?: ""))
            }
            Tag(stageName(job.stage))
        }
        TextLink(if (sent) "Hide the resume" else "Resume sent", { sent = !sent })
        if (sent) Sent(reach, job.id)
    }
}

@Composable
private fun Suggested(reach: Reach, item: Suggestion) {
    var chosen by rememberSaveable(item.id) { mutableStateOf("") }
    val answer = rememberAction()
    Panel {
        Text("${item.company}${item.title?.let { " · $it" } ?: ""}: move to ${stageName(item.stage)}?", style = Type.body)
        Quiet("From the mail “${item.subject}”, ${day(item.at)}")
        if (item.choices.isNotEmpty()) {
            Choice("Which role?", listOf("" to "Choose…") + item.choices.map { it.jobId to it.title }, chosen.takeIf { id -> item.choices.any { it.jobId == id } }.orEmpty()) { chosen = it }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            LButton("Accept", { answer.run { reach.repo.answerSuggestion(item.id, true, chosen.ifEmpty { null }) } },
                variant = Variant.Primary, enabled = !answer.busy && (item.choices.isEmpty() || chosen.isNotEmpty()))
            LButton("Dismiss", { answer.run { reach.repo.answerSuggestion(item.id, false, null) } }, variant = Variant.Ghost)
        }
        ErrorNote(answer.error)
    }
}

@Composable
internal fun TrackTab(reach: Reach, header: @Composable () -> Unit, open: (String) -> Unit) {
    val revision by reach.repo.revision.collectAsState()
    val jobs = load(Unit, revision) { reach.repo.jobs() }
    val settings = load(Unit, revision) { reach.repo.settings() }
    val suggestions = load(Unit, revision) { reach.repo.suggestions() }
    var view by rememberSaveable { mutableStateOf("By company") }
    var company by rememberSaveable { mutableStateOf("") }
    var role by rememberSaveable { mutableStateOf("") }
    var stage by rememberSaveable { mutableStateOf("") }
    var since by rememberSaveable { mutableStateOf("") }

    val every = jobs.data.orEmpty()
    val sent = applied(every)
    // What was picked can leave the list, and a drop-down can't show what it doesn't have.
    LaunchedEffect(jobs.data) {
        if (jobs.data == null) return@LaunchedEffect
        if (sent.none { it.companyName == company }) company = ""
        if (sent.none { it.stage == stage }) stage = ""
    }
    val after = since.toLongOrNull()?.let { Instant.now().minusSeconds(it * 86_400) }
    val shown = sent.filter { job ->
        (company.isEmpty() || job.companyName == company) && (role.isEmpty() || roleType(job.title) == role) &&
            (stage.isEmpty() || job.stage == stage) && (after == null || job.appliedAt?.let { Instant.parse(it) >= after } == true)
    }
    val groups = shown.sortedByDescending { it.appliedAt.orEmpty() }
        .groupBy { if (view == "By company") it.companyName else stageName(it.stage) }
    val wait = (settings.data?.get("followUpDays")?.jsonPrimitive?.intOrNull ?: 10) * 86_400L

    Page(header) {
        item(key = "top") {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                ErrorNote(jobs.error)
                if (jobs.data == null) {
                    if (jobs.error == null) Quiet("Loading…")
                    return@Column
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(
                        "Applied" to sent.size,
                        "Companies" to sent.map { it.companyName }.distinct().size,
                        "Replies" to sent.count(::replied),
                        "Interviews" to sent.count { it.stage == "interview" || it.stage == "offer" },
                    ).forEach { (name, n) ->
                        Panel(Modifier.weight(1f)) {
                            Text("$n", style = Type.heading)
                            Text(name, style = Type.label, maxLines = 1)
                        }
                    }
                }
                suggestions.data.orEmpty().forEach { Suggested(reach, it) }
                val late = due(every)
                if (late.isNotEmpty()) Panel {
                    Heading("Follow up")
                    late.forEach { job ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("${job.title}, ${job.companyName}", style = Type.body, modifier = Modifier.weight(1f).clickable { open(job.id) })
                            LButton("Done", {
                                reach.repo.patchJobSoon(job.id, "${job.title}, ${job.companyName}",
                                    mapOf("followUpAt" to JsonPrimitive(Instant.now().plusSeconds(wait).toString())))
                            })
                        }
                    }
                }
                if (sent.isEmpty()) {
                    Quiet("Nothing yet. Press “I applied” on a job and it shows here.")
                    return@Column
                }
                Segmented(listOf("By company", "By stage"), view, { view = it })
                val any = "" to "All"
                Choice("Company", listOf(any) + (sent.map { it.companyName } + company).filter { it.isNotEmpty() }.distinct().sorted().map { it to it }, company) { company = it }
                Choice("Role", listOf(any) + ROLES.map { it to it }, role) { role = it }
                Choice("Stage", listOf(any) + (sent.map { it.stage } + stage).filter { it.isNotEmpty() }.distinct().map { it to stageName(it) }, stage) { stage = it }
                Choice("Applied", listOf("" to "Any time", "30" to "Last 30 days", "90" to "Last 90 days", "365" to "Last year"), since) {
                    since = it
                }
            }
        }
        items(groups.entries.toList(), key = { "$view:${it.key}" }) { (name, list) ->
            val interviews = list.count { it.stage == "interview" }
            Panel {
                Heading(
                    "$name · ${plural(list.size, "role")}" +
                        if (view == "By company" && interviews > 0) ", ${plural(interviews, "interview")}" else "",
                )
                list.forEach { Role(reach, it, open) }
            }
        }
        items(replyRates(every), key = { "rate:${it.first}" }) { (name, rates) ->
            Panel {
                Heading("Replies, $name")
                rates.forEach { Text("${it.key}: ${it.replies} of ${it.of}", style = Type.body) }
            }
        }
    }
}
