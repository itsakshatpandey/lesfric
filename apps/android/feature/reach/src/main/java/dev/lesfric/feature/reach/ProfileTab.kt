package dev.lesfric.feature.reach

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.network.json
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import java.util.UUID
import kotlinx.coroutines.CancellationException

private fun uid() = UUID.randomUUID().toString()

private fun <T> List<T>.at(index: Int, value: T) = mapIndexed { i, x -> if (i == index) value else x }
private fun <T> List<T>.without(index: Int) = filterIndexed { i, _ -> i != index }

/** Blank rows are left behind, and text is cut to what the server accepts. */
private fun clean(p: Profile) = p.copy(
    contact = p.contact.copy(links = p.contact.links.filter { it.url.isNotBlank() }),
    items = p.items.filter { it.title.isNotBlank() }.map { item ->
        item.copy(bullets = item.bullets.filter { it.text.isNotBlank() })
    },
    skills = p.skills.map { g -> g.copy(items = g.items.map { it.trim() }.filter { it.isNotEmpty() }) },
    answers = p.answers.filter { it.question.isNotBlank() },
)

/** What is being edited. Kept through leaving the app to copy something. */
private data class Draft(val profile: Profile, val dirty: Boolean)

private val DRAFT = listSaver<androidx.compose.runtime.MutableState<Draft?>, String>(
    save = { state -> state.value?.let { listOf(json.encodeToString(Profile.serializer(), it.profile), it.dirty.toString()) }.orEmpty() },
    restore = { mutableStateOf(Draft(json.decodeFromString(Profile.serializer(), it[0]), it[1].toBoolean())) },
)

@Composable
private fun Field(label: String, value: String, type: KeyboardType = KeyboardType.Text, onChange: (String) -> Unit) =
    LTextField(label, value, onChange, keyboardType = type)

@Composable
private fun Removable(title: String, onRemove: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(title, style = Type.name, modifier = Modifier.weight(1f))
        IconTap(Icons.Rounded.Delete, "Remove $title", onRemove, filled = false)
    }
}

@Composable
internal fun ProfileTab(reach: Reach, header: @Composable () -> Unit) {
    val context = LocalContext.current
    var draft by rememberSaveable(saver = DRAFT) { mutableStateOf<Draft?>(null) }
    var failed by remember { mutableStateOf<String?>(null) }
    var pasting by rememberSaveable { mutableStateOf(false) }
    var pasted by rememberSaveable { mutableStateOf("") }
    var check by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var asking by remember { mutableStateOf<Skills?>(null) }
    var reading by rememberSaveable { mutableStateOf(false) }
    val save = rememberAction()
    val preview = rememberAction()
    // Only the server's own copy will do: an old one would be saved over a newer one.
    LaunchedEffect(Unit) {
        if (draft != null) return@LaunchedEffect
        try {
            draft = Draft(reach.repo.profile(), false)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            failed = e.displayMessage()
        }
    }
    val profile = draft?.profile
    val set = { value: Profile -> draft = Draft(value, true) }

    Page(header) {
        if (draft == null || profile == null) {
            item { if (failed != null) ErrorNote(failed) else Quiet("Loading…") }
            return@Page
        }
        item(key = "paste") {
            Panel {
                Quiet("Tailoring only uses what is written here, so include everything true, even if it doesn’t fit on one page.")
                TextLink("Paste your resume to fill the form", { pasting = !pasting })
                if (pasting || (profile.items.isEmpty() && pasted.isNotEmpty())) {
                    LTextField("The text of your resume", pasted, {
                        pasted = it
                        reading = false
                    }, singleLine = false, minLines = 6)
                    if (reading) {
                        ChatStep("import", { reach.repo.importPrompt(pasted) }, "Fill the form") {
                            val done = reach.repo.importProfile(pasted, it)
                            check = done.check
                            draft = Draft(done.draft, true)
                            reading = false
                            pasting = false
                        }
                    } else {
                        LButton("Make the prompt", { reading = true }, Modifier.fillMaxWidth(), enabled = pasted.trim().length >= 100)
                    }
                    Quiet("Nothing is saved until you press Save.")
                }
            }
        }
        item(key = "contact") {
            val c = profile.contact
            Panel {
                Heading("Contact")
                Field("First name", c.firstName) { set(profile.copy(contact = c.copy(firstName = it))) }
                Field("Last name", c.lastName) { set(profile.copy(contact = c.copy(lastName = it))) }
                Field("Email", c.email, KeyboardType.Email) { set(profile.copy(contact = c.copy(email = it))) }
                Field("Phone", c.phone, KeyboardType.Phone) { set(profile.copy(contact = c.copy(phone = it))) }
                Field("City", c.city) { set(profile.copy(contact = c.copy(city = it))) }
                c.links.forEachIndexed { i, link ->
                    Removable(link.label.ifEmpty { "Link" }) { set(profile.copy(contact = c.copy(links = c.links.without(i)))) }
                    Field("Label", link.label) { set(profile.copy(contact = c.copy(links = c.links.at(i, link.copy(label = it))))) }
                    Field("Link", link.url, KeyboardType.Uri) { set(profile.copy(contact = c.copy(links = c.links.at(i, link.copy(url = it))))) }
                }
                TextLink("+  Add a link", { set(profile.copy(contact = c.copy(links = c.links + Link()))) })
            }
        }
        item(key = "education") {
            Panel {
                Heading("Education")
                profile.education.forEachIndexed { i, e ->
                    val change = { value: Education -> set(profile.copy(education = profile.education.at(i, value))) }
                    Removable(e.school.ifEmpty { "School" }) { set(profile.copy(education = profile.education.without(i))) }
                    Field("School", e.school) { change(e.copy(school = it)) }
                    Field("Degree", e.degree) { change(e.copy(degree = it)) }
                    Field("Dates", e.dates) { change(e.copy(dates = it)) }
                    Field("Detail", e.detail) { change(e.copy(detail = it)) }
                }
                TextLink("+  Add education", { set(profile.copy(education = profile.education + Education(uid()))) })
            }
        }
        profile.items.forEachIndexed { i, entry ->
            item(key = "item:${entry.id}") {
                val change = { value: Item -> set(profile.copy(items = profile.items.at(i, value))) }
                Panel {
                    Removable(entry.title.ifEmpty { "New entry" }) { set(profile.copy(items = profile.items.without(i))) }
                    Choice("Kind", listOf("experience" to "Experience", "project" to "Project", "other" to "Other"), entry.kind) {
                        change(entry.copy(kind = it))
                    }
                    Field("Title", entry.title) { change(entry.copy(title = it)) }
                    Field("Organisation", entry.organisation) { change(entry.copy(organisation = it)) }
                    Field("Line under it", entry.subtitle) { change(entry.copy(subtitle = it)) }
                    Field("Dates", entry.dates) { change(entry.copy(dates = it)) }
                    Field("Stack", entry.stack) { change(entry.copy(stack = it)) }
                    // Held as typed, so that a new line can be started. Blank ones go on saving.
                    LTextField("Points, one per line", entry.bullets.joinToString("\n") { it.text }, { typed ->
                        change(entry.copy(bullets = typed.split('\n').take(12).mapIndexed { n, line ->
                            Bullet(entry.bullets.getOrNull(n)?.id ?: uid(), line)
                        }))
                    }, singleLine = false, minLines = 3)
                    entry.bullets.filter { it.text in check }.forEach { Warn("Check this against your resume: “${it.text}”") }
                }
            }
        }
        item(key = "add") {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                listOf("experience" to "Experience", "project" to "Project").forEach { (kind, label) ->
                    LButton("+ $label", { set(profile.copy(items = profile.items + Item(uid(), kind))) }, Modifier.weight(1f))
                }
            }
        }
        item(key = "skills") {
            Panel {
                Heading("Skills, as your resume lists them")
                profile.skills.forEachIndexed { i, g ->
                    val change = { value: SkillGroup -> set(profile.copy(skills = profile.skills.at(i, value))) }
                    Removable(g.group.ifEmpty { "Group" }) { set(profile.copy(skills = profile.skills.without(i))) }
                    Field("Group", g.group) { change(g.copy(group = it)) }
                    Field("Skills, commas between", g.items.joinToString(",")) { change(g.copy(items = it.split(','))) }
                }
                TextLink("+  Add a group", { set(profile.copy(skills = profile.skills + SkillGroup(uid()))) })
            }
        }
        item(key = "answers") {
            Panel {
                Heading("Saved answers")
                Quiet("Used to fill the same question next time.")
                profile.answers.forEachIndexed { i, a ->
                    val change = { value: SavedAnswer -> set(profile.copy(answers = profile.answers.at(i, value))) }
                    Removable("Answer ${i + 1}") { set(profile.copy(answers = profile.answers.without(i))) }
                    Field("Question", a.question) { change(a.copy(question = it)) }
                    LTextField("Answer", a.answer, { change(a.copy(answer = it)) }, singleLine = false, minLines = 2)
                }
                TextLink("+  Add an answer", { set(profile.copy(answers = profile.answers + SavedAnswer(uid()))) })
            }
        }
        item(key = "save") {
            val dirty = draft?.dirty == true
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                ErrorNote(save.error ?: preview.error)
                LButton(if (save.busy) "Saving…" else if (dirty) "Save" else "Saved", {
                    save.run {
                        val value = clean(profile)
                        val first = reach.repo.profile().items.isEmpty()
                        reach.repo.saveProfile(value)
                        draft = Draft(value, false)
                        check = emptyList()
                        if (first && value.items.isNotEmpty()) asking = reach.repo.skills()
                    }
                }, Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = dirty && !save.busy)
                LButton(if (preview.busy) "Preparing…" else "Preview PDF", {
                    preview.run { viewPdf(context, reach.repo.previewPdf()) }
                }, Modifier.fillMaxWidth(), enabled = !dirty && profile.items.isNotEmpty() && !preview.busy)
            }
        }
    }
    asking?.let { skills -> SkillSet(reach, skills) { asking = null } }
}
