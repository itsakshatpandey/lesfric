package dev.lesfric.feature.reach

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Variant
import java.security.SecureRandom
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

@Composable
internal fun AddJobSheet(reach: Reach, onDismiss: () -> Unit, onAdded: (String) -> Unit) {
    var url by rememberSaveable { mutableStateOf("") }
    var title by rememberSaveable { mutableStateOf("") }
    var company by rememberSaveable { mutableStateOf("") }
    var location by rememberSaveable { mutableStateOf("") }
    var description by rememberSaveable { mutableStateOf("") }
    val add = rememberAction()
    Sheet("Add a job", onDismiss) {
        LTextField("Link to the posting", url, { url = it }, keyboardType = KeyboardType.Uri)
        Quiet("Some links can be read by themselves. For others, give the title and company.")
        LTextField("Title", title, { title = it })
        LTextField("Company", company, { company = it })
        LTextField("Place", location, { location = it })
        LTextField("Description (paste it)", description, { description = it }, singleLine = false, minLines = 3)
        ErrorNote(add.error)
        SheetActions(if (add.busy) "Adding…" else "Add", {
            add.run {
                onAdded(
                    reach.repo.addJob(
                        mapOf("url" to url, "title" to title, "company" to company, "location" to location, "description" to description),
                    ).id,
                )
            }
        }, onDismiss, enabled = url.isNotBlank() && !add.busy)
    }
}

private val TOGGLES = listOf(
    "india" to "Search India", "yc" to "Search Y Combinator startups", "remote" to "Search remote roles",
    "unclearRemote" to "Keep remote roles that don’t say India is allowed", "abroad" to "Keep on-site roles outside India",
    "internships" to "Keep internships", "unknownPay" to "Keep roles with unknown pay",
)
private val NUMBERS = listOf(
    "gradYear" to "Graduation year", "maxYears" to "Most years of experience", "minSalaryLakh" to "Least pay, in lakh a year",
    "followUpDays" to "Follow up after (days)", "autoResumesPerDay" to "Resumes drafted by itself a day",
    "resumesPerDay" to "Resumes you can make a day", "scoreCallsPerDay" to "Comparison calls a day",
)
private val LISTS = listOf(
    "cities" to "Only these cities (comma between, empty is all of India)",
    "extraRoles" to "Also keep titles with", "hiddenWords" to "Hide titles with",
)
private val CURRENCIES = listOf("USD", "EUR", "GBP")

private fun randomTopic() =
    "reach-" + ByteArray(16).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }

@Composable
internal fun SettingsSheet(reach: Reach, onDismiss: () -> Unit) {
    val loaded = load(Unit, fresh = true) { reach.repo.settings() }
    Sheet("Reach settings", onDismiss) {
        ErrorNote(loaded.error)
        val settings = loaded.data
        if (settings == null) {
            if (loaded.error == null) Quiet("Loading…")
        } else {
            SettingsForm(reach, settings, onDismiss)
        }
    }
}

@Composable
private fun SettingsForm(reach: Reach, initial: JsonObject, onDismiss: () -> Unit) {
    // Kept as the server's own object, so that a setting this app doesn't know is sent back as it was.
    var values by remember { mutableStateOf<Map<String, kotlinx.serialization.json.JsonElement>>(initial) }
    var typed by remember {
        mutableStateOf(
            NUMBERS.associate { (key, _) -> key to (initial[key]?.takeIf { it !is JsonNull }?.jsonPrimitive?.content.orEmpty()) } +
                LISTS.associate { (key, _) -> key to (initial[key] as? JsonArray).orEmpty().joinToString(", ") { it.jsonPrimitive.content } } +
                CURRENCIES.associateWith { initial["rates"]?.jsonObject?.get(it)?.jsonPrimitive?.content.orEmpty() },
        )
    }
    val save = rememberAction()
    val write = { key: String, value: String -> typed = typed + (key to value) }
    TOGGLES.forEach { (key, label) ->
        Toggle(label, values[key]?.jsonPrimitive?.booleanOrNull == true) { values = values + (key to JsonPrimitive(it)) }
    }
    NUMBERS.forEach { (key, label) ->
        LTextField(label, typed[key].orEmpty(), { write(key, it) }, keyboardType = KeyboardType.Number)
    }
    LISTS.forEach { (key, label) -> LTextField(label, typed[key].orEmpty(), { write(key, it) }) }
    Heading("Exchange rates, rupees for one")
    CURRENCIES.forEach { code -> LTextField(code, typed[code].orEmpty(), { write(code, it) }, keyboardType = KeyboardType.Decimal) }
    val topic = values["ntfyTopic"]?.jsonPrimitive?.contentOrNull.orEmpty()
    LTextField("Phone notifications: an ntfy.sh topic (empty is off)", topic, { values = values + ("ntfyTopic" to JsonPrimitive(it.trim())) })
    Quiet("Anyone who knows a topic’s name can read it, so use a random one. Only job titles and company names are sent.")
    TextLink("Make a random topic", { values = values + ("ntfyTopic" to JsonPrimitive(randomTopic())) })
    ErrorNote(save.error)
    LButton(if (save.busy) "Saving…" else "Save", {
        save.run {
            val numbers = NUMBERS.associate { (key, label) ->
                val value = typed[key].orEmpty().trim()
                key to when {
                    value.isEmpty() && key == "minSalaryLakh" -> JsonNull
                    else -> JsonPrimitive(value.toIntOrNull() ?: value.toDoubleOrNull() ?: error("$label has to be a number"))
                }
            }
            val lists = LISTS.associate { (key, _) ->
                key to JsonArray(typed[key].orEmpty().split(',').map { it.trim() }.filter { it.isNotEmpty() }.map(::JsonPrimitive))
            }
            val rates = JsonObject(CURRENCIES.associateWith { JsonPrimitive(typed[it]?.toDoubleOrNull() ?: error("The $it rate has to be a number")) })
            reach.repo.saveSettings(JsonObject(values + numbers + lists + ("rates" to rates)))
            onDismiss()
        }
    }, Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = !save.busy)
}
