package dev.lesfric.feature.reflect.chronicle.ui

import dev.lesfric.core.ui.unsaved
import dev.lesfric.core.network.isNew
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.runtime.saveable.rememberSaveable
import java.time.ZoneId
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.IconTap
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Segmented
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import dev.lesfric.feature.reflect.chronicle.data.Category
import dev.lesfric.feature.reflect.chronicle.data.ChronicleRepository
import dev.lesfric.feature.reflect.chronicle.data.GoalOption
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** Stands for time with no category in the statistics. */
internal const val NO_CATEGORY = "none"

/** Every category with the goals linked to it. */
@Composable
internal fun CategoriesView(repo: ChronicleRepository, zone: ZoneId, today: String, now: Long) {
    val categories = load(repo, "categories") { repo.categories() }
    var openId by rememberSaveable { mutableStateOf<String?>(null) }
    val opened = if (openId == NO_CATEGORY) Category(NO_CATEGORY, "No category", "", false) else categories.data?.firstOrNull { it.id == openId }
    if (opened != null) {
        BackHandler { openId = null }
        Column(Modifier.fillMaxSize()) {
            Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 20.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                IconTap(Icons.AutoMirrored.Rounded.ArrowBack, "Back to categories", { openId = null })
                Box(Modifier.padding(start = 10.dp).size(22.dp).background(categoryColors[opened.color] ?: noCategory, CircleShape))
                Text(opened.name, style = Type.heading, modifier = Modifier.padding(start = 10.dp))
            }
            StatsView(repo, zone, today, now, opened.id)
        }
        return
    }
    val goals = load(repo, "goals") { repo.goals() }
    /** Open sheet: `Result(null)` creates a category, `Result(c)` edits c. */
    var sheet by remember { mutableStateOf<Editing?>(null) }
    fun link(goalId: String, categoryId: String?) = repo.setGoalCategorySoon(goalId, categoryId)

    val all = goals.data.orEmpty()
    val byId = all.associateBy { it.id }
    // A category covers a whole subtree, so only a goal with no categorised parent can change it.
    val free = all.filter { !isNew(it.id) }.filter { byId[it.parentGoalId]?.categoryId == null }
    fun below(goal: GoalOption): Int = all.filter { it.parentGoalId == goal.id }.sumOf { 1 + below(it) }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 6.dp, bottom = 40.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Link a goal to a category and its sub-goals, tasks and tracked time come with it.", style = Type.bodySmall)
                LButton("+  New category", { sheet = Editing(null) }, Modifier.fillMaxWidth())
                ErrorNote(categories.error ?: goals.error)
            }
        }
        item {
            Row(Modifier.fillMaxWidth().card().padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(Modifier.size(26.dp).background(noCategory, CircleShape))
                Text("No category", style = Type.heading, modifier = Modifier.weight(1f))
                LButton("See statistics", { openId = NO_CATEGORY }, variant = Variant.Ghost, modifier = Modifier.semantics { contentDescription = "Statistics for time with no category" })
            }
        }
        items(categories.data.orEmpty(), key = { it.id }) { category ->
            Column(Modifier.fillMaxWidth().unsaved(category.id).card().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Box(Modifier.size(26.dp).background(categoryColors[category.color] ?: noCategory, CircleShape))
                    Column(Modifier.weight(1f)) {
                        Text(category.name + if (category.archived) "  · archived" else "", style = Type.heading)
                        if (category.autoJournal) Text("journals its entries", style = Type.label)
                        if (category.leisure) Text("not in focus %", style = Type.label)
                    }
                    IconTap(Icons.Rounded.Edit, "Edit ${category.name}", { sheet = Editing(category) })
                }
                LButton("See statistics", { openId = category.id }, Modifier.fillMaxWidth().semantics { contentDescription = "Statistics for ${category.name}" }, variant = Variant.Ghost)
                val linked = free.filter { it.categoryId == category.id }
                if (linked.isEmpty()) Text("No goals linked yet.", style = Type.bodySmall)
                linked.forEach { goal ->
                    Row(
                        Modifier.fillMaxWidth().unsaved(goal.id).background(Tokens.raised, Pill).padding(start = 16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(goal.name, style = Type.body)
                            val n = below(goal)
                            if (n > 0) Text("+ $n sub-goal${if (n == 1) "" else "s"}", style = Type.label)
                        }
                        IconTap(Icons.Rounded.Close, "Unlink ${goal.name}", { link(goal.id, null) }, filled = false)
                    }
                }
                val linkable = free.filter { it.categoryId != category.id }
                if (!category.archived && linkable.isNotEmpty()) {
                    val names = categories.data.orEmpty().associate { it.id to it.name }
                    Choice(
                        "Link a goal to ${category.name}",
                        listOf("" to "Link a goal…") + linkable.map { g ->
                            g.id to g.name + (names[g.categoryId]?.let { " (now in $it)" } ?: "")
                        },
                        "",
                    ) { if (it.isNotEmpty()) link(it, category.id) }
                }
            }
        }
    }
    sheet?.let { CategorySheet(repo, it.category) { sheet = null } }
}

private class Editing(val category: Category?)

/** Name and colour of a category, for creating one or editing it. */
@Composable
internal fun CategorySheet(
    repo: ChronicleRepository,
    category: Category?,
    onSaved: (Category) -> Unit = {},
    initialName: String = "",
    onDismiss: () -> Unit,
) {
    var name by remember { mutableStateOf(category?.name ?: initialName) }
    var color by remember { mutableStateOf(category?.color ?: "blue") }
    var autoJournal by remember { mutableStateOf(category?.autoJournal ?: false) }
    var leisure by remember { mutableStateOf(category?.leisure ?: false) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    fun run(block: suspend () -> Unit) {
        error = null
        busy = true
        scope.launch {
            try {
                block()
                onDismiss()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = describe(e)
                busy = false
            }
        }
    }

    Sheet(if (category == null) "New category" else "Edit category", onDismiss) {
        LTextField("Name", name, { name = it }, placeholder = "Work, Learning, Health…")
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            categoryColors.forEach { (key, value) ->
                Box(
                    Modifier.size(38.dp)
                        .border(2.dp, if (key == color) Tokens.signal else Tokens.bg, CircleShape)
                        .clickable { color = key }
                        .semantics { contentDescription = "Colour $key" }
                        .padding(6.dp).background(value, CircleShape),
                )
            }
        }
        Label("Journal its time entries automatically")
        Segmented(listOf("off", "on"), if (autoJournal) "on" else "off", { autoJournal = it == "on" })
        Text("Each finished entry adds its title and description to this category’s journal page for that day.", style = Type.bodySmall)
        Label("Leave out of focus %")
        Segmented(listOf("off", "on"), if (leisure) "on" else "off", { leisure = it == "on" })
        Text("Its time doesn’t count in your daily focus or any other focus figure, and you aren’t nudged while tracking it.", style = Type.bodySmall)
        ErrorNote(error)
        LButton(
            if (category == null) "Add category" else "Save",
            {
                val body = buildJsonObject { put("name", name.trim()); put("color", color); put("autoJournal", autoJournal); put("leisure", leisure) }
                // A name can be taken already, which the form has to say.
                if (category != null && name.trim() == category.name) {
                    repo.editCategorySoon(category.id, body)
                    onDismiss()
                } else run {
                    onSaved(
                        if (category == null) repo.createCategory(name.trim(), color, autoJournal, leisure)
                        else repo.updateCategory(category.id, body),
                    )
                }
            },
            Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = !busy && name.isNotBlank(),
        )
        if (category != null) {
            LButton(
                if (category.archived) "Unarchive" else "Archive",
                { repo.editCategorySoon(category.id, buildJsonObject { put("archived", !category.archived) }); onDismiss() },
                Modifier.fillMaxWidth(), enabled = !busy,
            )
            LButton(
                if (confirmDelete) "Tap again to delete. Goals and entries lose it." else "Delete category",
                { if (!confirmDelete) confirmDelete = true else { repo.deleteCategorySoon(category.id); onDismiss() } },
                Modifier.fillMaxWidth(), variant = if (confirmDelete) Variant.Danger else Variant.Ghost, enabled = !busy,
            )
        }
    }
}
