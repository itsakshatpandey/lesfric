package dev.lesfric.feature.reach

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import dev.lesfric.core.network.json

@Composable
internal fun JobScreen(reach: Reach, id: String, onBack: () -> Unit, onSkill: (String) -> Unit) {
    val context = LocalContext.current
    val revision by reach.repo.revision.collectAsState()
    val job = load(id, revision) { reach.repo.job(id) }
    val skills = load(Unit, revision) { reach.repo.skills() }
    val status = load(Unit, revision) { reach.repo.state() }
    val opening = rememberAction()
    // Set on leaving for the application, to ask about it on the way back.
    var asking by rememberSaveable(id) { mutableStateOf(false) }
    var menu by remember { mutableStateOf<Ask?>(null) }
    val all = remember(skills.data) { states(skills.data) }

    Page(header = { TextLink("←  All jobs", onBack) }) {
        val data = job.data
        if (data == null) {
            item { if (job.error != null) ErrorNote(job.error) else Quiet("Loading…") }
            return@Page
        }
        val head = data.head
        val sent = data.stage in APPLIED_STAGES
        fun move(stage: String) =
            reach.repo.patchJobSoon(data.id, "${data.title}, ${data.companyName}", mapOf("stage" to JsonPrimitive(stage)))

        item(key = "title") {
            Panel {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Monogram(data.companyName)
                    Quiet(data.companyName, Modifier.weight(1f))
                    VerdictBadge(head)
                }
                Text(data.title, style = Type.title.copy(fontSize = Type.heading.fontSize * 1.3f, lineHeight = Type.heading.lineHeight * 1.4f))
                if (data.top) TopBadge()
                Facts(head, payText(head))
                Quiet((data.reasons + "found through ${SOURCES[data.origin] ?: data.origin}").joinToString(" · "))
                if (data.closedAt != null) Warn("This posting has closed.")
                if (!sent && data.closedAt == null) {
                    LButton(if (opening.busy) "Preparing…" else "Open application", {
                        opening.run {
                            val profile = reach.repo.profile()
                            val pdf = data.resume?.let { reach.repo.pdf(it.id) }
                            // Also in Downloads, for a form that has to be given the file by hand.
                            pdf?.let { savePdf(context, it) }
                            asking = true
                            openApplication(context, data, profile, pdf)
                        }
                    }, Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = !opening.busy)
                    Quiet("Opens the form here, where it can be filled for you to check.")
                    TextLink("Open in the phone’s browser", {
                        asking = true
                        openWeb(context, data.applyUrl)
                    })
                }
                if (!sent && asking) Text("Did you apply?", style = Type.name)
                if (!sent) LButton(if (asking) "Yes, I applied" else "I applied", {
                    move("applied")
                    asking = false
                }, Modifier.fillMaxWidth())
                TextLink("See the posting", { openWeb(context, data.url) })
                ErrorNote(opening.error ?: job.error)
            }
        }
        if (sent) item(key = "sent") { WhatTheyHave(reach, data, all) }
        item(key = "skills") { SkillGaps(data, all, status.data?.profileReady == true) { menu = it } }
        item(key = "fit") { FitPanel(reach, data) }
        if (!sent) item(key = "resume") { ResumePanel(reach, data) }
        data.resume?.let { resume -> item(key = "answers") { Answers(reach, resume) } }
        item(key = "stage") { key(data.id) { StagePanel(reach, data) } }
        item(key = "description") { Description(reach, data) }
    }
    menu?.let { ask -> SkillSheet(reach, ask.any, all, ask.quote, onSkill) { menu = null } }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SkillGaps(job: Job, all: Map<String, SkillState>, ready: Boolean, pick: (Ask) -> Unit) {
    val asks = job.head.allAsks
    Panel {
        Heading("Skills")
        if (asks.isNullOrEmpty()) {
            Quiet(if (job.description.isNullOrEmpty()) "No skills to compare yet" else "No skills named in the posting")
            return@Panel
        }
        if (!ready) Quiet("Add your resume to see gaps")
        val must = asks.filter { it.need == "must" }
        val of = { state: SkillState -> must.filter { all.of(it) == state } }
        listOf(
            "Missing" to of(SkillState.Missing),
            "Learning" to of(SkillState.Learning),
            "You know these, but they aren’t on your resume" to of(SkillState.Known),
            "On your resume" to of(SkillState.Resume),
            "Nice to have" to asks.filter { it.need == "plus" },
            "Also mentioned" to asks.filter { it.need == "named" },
        ).filter { it.second.isNotEmpty() }.forEach { (title, list) ->
            Label(title)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                list.forEach { ask ->
                    Row(
                        Modifier.clickable { pick(ask) }.card(Tokens.raised, Pill).padding(horizontal = 12.dp, vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        SkillDot(all.of(ask))
                        Text(ask.label, style = Type.bodySmall.copy(color = Tokens.text))
                    }
                }
            }
        }
    }
}

@Composable
private fun FitPanel(reach: Reach, job: Job) {
    var asking by rememberSaveable(job.id) { mutableStateOf(false) }
    val fit = job.fit
    Panel {
        Heading("How it suits you")
        if (fit == null) {
            Quiet("Not compared yet")
        } else {
            Text("${verdictOf(job.head).first} · ${fit.wants}", style = Type.body)
            if (fit.strengths.isNotEmpty()) Quiet("Going for you: ${fit.strengths.joinToString(" · ")}")
            if (fit.gaps.isNotEmpty()) Quiet("Also wanted: ${fit.gaps.joinToString(" · ")}")
            if (fit.stale) Quiet("Your skills have changed since this was compared.")
        }
        if (asking) {
            ChatStep("compare-${job.id}", { reach.repo.comparePrompt(job.id) }, "Save the comparison") {
                reach.repo.compareReply(it)
                asking = false
            }
        } else if ((fit == null || fit.stale) && !job.description.isNullOrEmpty()) {
            LButton(if (fit != null) "Compare again" else "Compare with my resume", { asking = true }, Modifier.fillMaxWidth())
        }
    }
}

/** The resume as text, the way it will read. */
@Composable
internal fun ResumeText(resume: Resume) {
    val c = resume.content
    SelectionContainer {
        androidx.compose.foundation.layout.Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("${c.contact.firstName} ${c.contact.lastName}", style = Type.name)
            c.education.forEach { Quiet("${it.school}, ${it.degree} (${it.dates})") }
            c.items.forEach { item ->
                Text(listOf(item.title, item.organisation).filter { it.isNotEmpty() }.joinToString(", "), style = Type.body.copy(fontWeight = Type.strong))
                if (item.dates.isNotEmpty()) Quiet(item.dates)
                item.bullets.forEach { Text("•  ${it.text}", style = Type.body) }
            }
            c.skills.forEach { Text("${it.group}: ${it.items.joinToString(", ")}", style = Type.body) }
        }
    }
}

@Composable
private fun Changes(resume: Resume) {
    var changes by remember { mutableStateOf(false) }
    var refused by remember { mutableStateOf(false) }
    if (resume.changes.isNotEmpty()) {
        TextLink("${plural(resume.changes.size, "change")} from your full resume", { changes = !changes })
        if (changes) resume.changes.forEach { c ->
            when (c.kind) {
                "skill" -> Quiet("Added from your skill set: ${c.after}")
                "dropped" -> Quiet("Left out: ${c.before}")
                else -> {
                    Text(c.after.orEmpty(), style = Type.body)
                    Quiet("Was: ${c.before}")
                }
            }
        }
    }
    if (resume.refused.isNotEmpty()) {
        TextLink("Kept your wording (${resume.refused.size})", { refused = !refused })
        if (refused) resume.refused.forEach {
            Quiet("Tried: ${it.tried}")
            Text(it.why, style = Type.bodySmall)
        }
    }
    if (resume.gaps.isNotEmpty()) Quiet("Gaps: ${resume.gaps.joinToString(" · ")}")
}

/** Save and share for one resume. */
@Composable
private fun PdfButtons(reach: Reach, id: String) {
    val context = LocalContext.current
    val get = rememberAction()
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        LButton("Save PDF", { get.run { savePdf(context, reach.repo.pdf(id)) } }, Modifier.weight(1f), enabled = !get.busy)
        LButton("Share", { get.run { sharePdf(context, reach.repo.pdf(id)) } }, Modifier.weight(1f), enabled = !get.busy)
    }
    ErrorNote(get.error)
}

@Composable
private fun ResumePanel(reach: Reach, job: Job) {
    val make = rememberAction()
    var asking by rememberSaveable(job.id) { mutableStateOf(false) }
    var showing by rememberSaveable(job.id) { mutableStateOf(false) }
    var editing by rememberSaveable(job.id) { mutableStateOf(false) }
    val resume = job.resume
    val locked = resume?.lockedAt != null
    Panel {
        Heading("Resume for this job")
        if (resume != null) {
            Quiet(
                (if (resume.general) "Your general resume" else "Tailored to this job") + " · ${plural(resume.pages, "page")}" +
                    if (locked) " · sent, so it no longer changes" else "",
            )
            if (resume.pages > 1) Warn("This is ${resume.pages} pages")
            if (resume.notShown.isNotEmpty()) Quiet("Not shown in this version: ${resume.notShown.joinToString(", ")}")
            Changes(resume)
            if (showing) ResumeText(resume)
            if (editing && !locked) Editor(reach, resume) { editing = false }
        }
        ErrorNote(make.error)
        if (asking && !locked) {
            ChatStep("resume-${job.id}", { reach.repo.resumePrompt(job.id) }, "Make the resume") {
                reach.repo.makeResume(job.id, it)
                asking = false
            }
            TextLink("Cancel", { asking = false })
        } else if (!locked) {
            if (resume == null) Quiet(
                "Tailoring takes one copy and paste with ChatGPT. Reach checks the answer against your own resume, so nothing untrue gets in.",
            )
            LButton(
                if (resume != null) "Tailor again" else "Tailor my resume", { asking = true }, Modifier.fillMaxWidth(),
                variant = if (resume == null) Variant.Primary else Variant.Default,
                enabled = !make.busy && !job.description.isNullOrEmpty(),
            )
            if (resume == null) LButton(
                if (make.busy) "Making it…" else "Use it as it is", { make.run { reach.repo.makeResume(job.id, null) } },
                Modifier.fillMaxWidth(), variant = Variant.Ghost, enabled = !make.busy,
            )
        }
        if (resume != null) {
            PdfButtons(reach, resume.id)
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                TextLink(if (showing) "Hide text" else "Show text", { showing = !showing })
                if (!locked) TextLink("Edit", { editing = !editing })
            }
        }
    }
}

@Composable
private fun Editor(reach: Reach, resume: Resume, done: () -> Unit) {
    val save = rememberAction()
    var lines by remember(resume.id) {
        mutableStateOf(resume.content.items.associate { item -> item.id to item.bullets.joinToString("\n") { it.text } })
    }
    resume.content.items.forEach { item ->
        LTextField("${item.title} (one line per point)", lines[item.id].orEmpty(), { lines = lines + (item.id to it) }, singleLine = false, minLines = 3)
    }
    ErrorNote(save.error)
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        LButton("Save", {
            save.run {
                val items = resume.content.items.map { item -> item.copy(bullets = bulletsOf(lines[item.id].orEmpty(), item.bullets)) }
                val content = json.encodeToJsonElement(Content.serializer(), resume.content.copy(items = items))
                reach.repo.patchResume(resume.id, buildJsonObject { put("content", content) })
                done()
            }
        }, Modifier.weight(1f), variant = Variant.Primary, enabled = !save.busy)
        LButton("Cancel", done, Modifier.weight(1f), variant = Variant.Ghost)
    }
}

private val FROM = mapOf("saved" to "saved before", "profile" to "from your resume", "drafted" to "drafted", "you" to "yours")

@Composable
private fun Answers(reach: Reach, resume: Resume) {
    if (resume.answers.isEmpty()) return
    val context = LocalContext.current
    val save = rememberAction()
    var edits by remember(resume.id) { mutableStateOf(emptyMap<String, String>()) }
    val locked = resume.lockedAt != null
    Panel {
        Heading("Answers for the form")
        // What needs the user comes first.
        resume.answers.sortedBy { !it.answer.isNullOrEmpty() }.forEach { a ->
            val value = edits[a.question] ?: a.answer.orEmpty()
            when {
                locked -> {
                    Label(a.question)
                    Text(a.answer ?: "Not answered", style = Type.body)
                }
                // A saved answer may not be one of this form's choices; it is still shown.
                a.options.isNotEmpty() -> Choice(a.question, listOf("" to "Choose…") + (a.options + value).filter { it.isNotEmpty() }.distinct().map { it to it }, value) {
                    edits = edits + (a.question to it)
                }
                else -> LTextField(a.question, value, { edits = edits + (a.question to it) }, singleLine = false, minLines = 2)
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                if (a.answer.isNullOrEmpty()) Warn("Needs you") else Quiet(FROM[a.from ?: "you"] ?: "yours")
                if (value.isNotEmpty()) TextLink("Copy", {
                    copy(context, a.question, value)
                    toast(context, "Copied")
                })
            }
        }
        ErrorNote(save.error)
        if (!locked && edits.isNotEmpty()) LButton("Save answers", {
            save.run {
                val answers = resume.answers.map { a ->
                    edits[a.question]?.let { typed -> a.copy(answer = typed.ifEmpty { null }) } ?: a
                }
                val list: JsonElement = json.encodeToJsonElement(ListSerializer(Answer.serializer()), answers)
                reach.repo.patchResume(resume.id, buildJsonObject { put("answers", list) })
                edits = emptyMap()
            }
        }, Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = !save.busy)
    }
}

@Composable
private fun StagePanel(reach: Reach, job: Job) {
    var note by rememberSaveable { mutableStateOf(job.note) }
    val name = "${job.title}, ${job.companyName}"
    Panel {
        Heading("Where it stands")
        Choice("Stage", STAGES.toList(), job.stage) { reach.repo.patchJobSoon(job.id, name, mapOf("stage" to JsonPrimitive(it))) }
        job.appliedAt?.let { Quiet("Applied ${day(it)}") }
        job.followUpAt?.let { Quiet("Follow up ${day(it)}") }
        LTextField("Note", note, { note = it }, singleLine = false, minLines = 2)
        if (note != job.note) LButton("Save note", {
            reach.repo.patchJobSoon(job.id, name, mapOf("note" to JsonPrimitive(note)))
        }, Modifier.fillMaxWidth())
    }
}

@Composable
private fun Description(reach: Reach, job: Job) {
    var all by rememberSaveable(job.id) { mutableStateOf(false) }
    var pasted by rememberSaveable(job.id) { mutableStateOf("") }
    val save = rememberAction()
    Panel {
        Heading("Description")
        val description = job.description
        if (!description.isNullOrEmpty()) {
            SelectionContainer {
                Text(description, style = Type.body, maxLines = if (all) Int.MAX_VALUE else 14, overflow = TextOverflow.Ellipsis)
            }
            TextLink(if (all) "Show less" else "Show all", { all = !all })
        } else {
            Quiet("This posting’s description couldn’t be read. Paste it here to see the skills it asks for.")
            LTextField("Description", pasted, { pasted = it }, singleLine = false, minLines = 6)
            ErrorNote(save.error)
            LButton("Save description", {
                save.run { reach.repo.patchJob(job.id, mapOf("description" to JsonPrimitive(pasted))) }
            }, Modifier.fillMaxWidth(), enabled = pasted.isNotBlank() && !save.busy)
        }
    }
}

/** What the interviewer has in front of them. */
@Composable
private fun WhatTheyHave(reach: Reach, job: Job, all: Map<String, SkillState>) {
    val resume = job.resume
    val soon = job.stage == "test" || job.stage == "interview"
    val lacking = job.head.allAsks.orEmpty().filter { it.need == "must" && all.of(it).isGap }
    var text by rememberSaveable(job.id) { mutableStateOf(false) }
    var posting by rememberSaveable(job.id) { mutableStateOf(false) }
    Panel {
        Heading(if (soon) "Before your interview" else "What they have")
        if (soon && lacking.isNotEmpty()) Text("They ask for, and your resume doesn’t show: ${lacking.joinToString(", ") { it.label }}", style = Type.body)
        if (resume == null) {
            Quiet("No resume was saved for this one.")
            return@Panel
        }
        Quiet(if (resume.general) "Your general resume" else "The resume tailored to this job")
        PdfButtons(reach, resume.id)
        TextLink("The resume sent", { text = !text })
        if (text) ResumeText(resume)
        Changes(resume)
        resume.jobDescription?.let {
            TextLink("The description as it was", { posting = !posting })
            if (posting) SelectionContainer { Text(it, style = Type.body) }
        }
    }
}
