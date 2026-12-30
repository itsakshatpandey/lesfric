package dev.lesfric.feature.reach

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Star
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private val SHOW = listOf(
    "" to "All", "on" to "Switched on", "off" to "Switched off", "failing" to "Failing",
    "open" to "With open roles", "manual" to "Check these yourself",
)

private val GROUP_OPTIONS = GROUPS.map { g -> g to g.replaceFirstChar { it.uppercase() } }

@Composable
internal fun CompaniesTab(reach: Reach, header: @Composable () -> Unit) {
    val context = LocalContext.current
    val revision by reach.repo.revision.collectAsState()
    val companies = load(Unit, revision) { reach.repo.companies() }
    val jobs = load(Unit, revision) { reach.repo.jobs() }
    var q by rememberSaveable { mutableStateOf("") }
    var group by rememberSaveable { mutableStateOf("") }
    var show by rememberSaveable { mutableStateOf("") }
    // The id being edited, or "new".
    var editing by rememberSaveable { mutableStateOf("") }
    val action = rememberAction()

    val open = remember(jobs.data) {
        jobs.data.orEmpty().filter { it.companyId != null && it.closedAt == null && it.verdict != "out" }.groupingBy { it.companyId }.eachCount()
    }
    val sent = remember(jobs.data) { applied(jobs.data.orEmpty()).groupingBy { it.companyId }.eachCount() }
    val all = companies.data.orEmpty()
    val list = remember(all, q, group, show, open) {
        all.filter { c ->
            (q.isBlank() || c.name.contains(q.trim(), ignoreCase = true)) && (group.isEmpty() || c.group == group) && when (show) {
                "on" -> c.enabled
                "off" -> !c.enabled
                "failing" -> c.lastError != null && c.enabled
                "open" -> c.id in open
                "manual" -> c.source.kind == "manual"
                else -> true
            }
        }.sortedWith(compareByDescending<Company> { it.favourite }.thenBy { it.name.lowercase() })
    }

    Page(header) {
        item(key = "top") {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                LTextField("Search companies", q, { q = it })
                Choice("Group", listOf("" to "All groups") + GROUP_OPTIONS, group) { group = it }
                Choice("Show", SHOW, show) { show = it }
                Quiet(if (companies.data == null) "Loading…" else plural(list.size, "company", "companies"))
                if (group.isNotEmpty()) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    listOf(true, false).forEach { enabled ->
                        LButton("All ${if (enabled) "on" else "off"}", {
                            action.run {
                                for (c in all.filter { it.group == group && it.enabled != enabled }) {
                                    reach.repo.patchCompany(c.id, buildJsonObject { put("enabled", enabled) })
                                }
                            }
                        }, Modifier.weight(1f), enabled = !action.busy)
                    }
                }
                LButton("Add company", { editing = "new" }, Modifier.fillMaxWidth(), variant = Variant.Primary)
                LButton("Add missing starters", {
                    action.run { toast(context, "Added ${reach.repo.addStarters()}") }
                }, Modifier.fillMaxWidth(), variant = Variant.Ghost, enabled = !action.busy)
                ErrorNote(companies.error ?: action.error)
            }
        }
        items(list, key = { it.id }) { c ->
            Panel {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(c.name, style = Type.name, modifier = Modifier.weight(1f))
                    IconTap(
                        if (c.favourite) Icons.Rounded.Star else Icons.Outlined.Star,
                        if (c.favourite) "Unfavourite ${c.name}" else "Favourite ${c.name}",
                        { reach.repo.patchCompanySoon(c.id, c.name, mapOf("favourite" to JsonPrimitive(!c.favourite))) },
                        filled = c.favourite,
                    )
                    IconTap(Icons.Rounded.Edit, "Edit ${c.name}", { editing = c.id }, filled = false)
                    Switch(
                        c.enabled,
                        { reach.repo.patchCompanySoon(c.id, c.name, mapOf("enabled" to JsonPrimitive(it))) },
                        colors = SwitchDefaults.colors(checkedTrackColor = Tokens.signal, checkedThumbColor = Tokens.onSignal),
                    )
                }
                Quiet(
                    companyPay(c.payLakh, c.payBasis, c.payNote ?: "reported") +
                        when {
                            c.source.kind == "manual" -> " · check it yourself"
                            c.lastCheckedAt != null -> " · checked ${ago(c.lastCheckedAt)}"
                            else -> " · not checked yet"
                        } +
                        (open[c.id]?.let { " · ${plural(it, "open role")}" } ?: "") +
                        (sent[c.id]?.let { " · applied to $it" } ?: ""),
                )
                c.careersUrl?.let { url -> TextLink("Careers page", { openWeb(context, url) }) }
                if (c.enabled) c.lastError?.let { Warn(it) }
            }
        }
    }
    if (editing.isNotEmpty()) {
        val company = all.firstOrNull { it.id == editing }
        if (editing == "new" || company != null) CompanySheet(reach, company) { editing = "" }
    }
}

@Composable
private fun CompanySheet(reach: Reach, company: Company?, onDismiss: () -> Unit) {
    var name by rememberSaveable { mutableStateOf(company?.name.orEmpty()) }
    var url by rememberSaveable { mutableStateOf(company?.careersUrl.orEmpty()) }
    var group by rememberSaveable { mutableStateOf(company?.group ?: "product") }
    var cadence by rememberSaveable { mutableStateOf(company?.cadence ?: "daily") }
    var pay by rememberSaveable { mutableStateOf(company?.takeIf { it.payBasis == "yours" }?.payLakh?.let(::lakh).orEmpty()) }
    var said by rememberSaveable { mutableStateOf("") }
    var removing by remember { mutableStateOf(false) }
    val action = rememberAction()
    Sheet(company?.name ?: "Add a company", onDismiss) {
        if (said.isNotEmpty()) {
            Text(said, style = Type.body)
            LButton("Done", onDismiss, Modifier.fillMaxWidth(), variant = Variant.Primary)
            return@Sheet
        }
        LTextField("Name", name, { name = it })
        LTextField("Careers link", url, { url = it }, keyboardType = KeyboardType.Uri)
        Choice("Group", GROUP_OPTIONS, group) { group = it }
        if (company != null) {
            Choice("Check", listOf("hourly" to "Every hour", "daily" to "Once a day"), cadence) { cadence = it }
            LTextField("Your figure for its fresher pay, in lakh", pay, { pay = it }, keyboardType = KeyboardType.Decimal)
        }
        ErrorNote(action.error)
        val complete = name.isNotBlank() && (company != null || url.isNotBlank())
        LButton(if (action.busy) "Reading the feed…" else if (company != null) "Save" else "Add", {
            action.run {
                if (company == null) {
                    val done = reach.repo.addCompany(name, url, group)
                    said = done.message ?: "Added. It lists ${done.roles} roles."
                } else {
                    reach.repo.patchCompany(company.id, buildJsonObject {
                        put("name", name.trim())
                        put("group", group)
                        put("cadence", cadence)
                        if (url.isNotBlank() && url != company.careersUrl) put("careersUrl", url.trim())
                        if (pay.isNotBlank()) put("payLakh", pay.toDoubleOrNull() ?: error("Pay has to be a number"))
                        else if (company.payBasis == "yours") put("payLakh", text(null))
                    })
                    onDismiss()
                }
            }
        }, Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = complete && !action.busy)
        if (company != null) {
            // Asked twice, since it can't be undone.
            LButton(if (removing) "Really remove? Its jobs are kept" else "Remove", {
                if (!removing) removing = true else action.run {
                    reach.repo.deleteCompany(company.id)
                    onDismiss()
                }
            }, Modifier.fillMaxWidth(), variant = if (removing) Variant.Danger else Variant.Ghost)
        }
    }
}
