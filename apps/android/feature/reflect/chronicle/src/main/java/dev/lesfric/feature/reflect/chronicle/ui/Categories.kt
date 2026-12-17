package dev.lesfric.feature.reflect.chronicle.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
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
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.feature.reflect.chronicle.data.Category
import dev.lesfric.feature.reflect.chronicle.data.ChronicleRepository
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

@Composable
internal fun CategoriesSheet(repo: ChronicleRepository, onDismiss: () -> Unit) {
    val categories = load(repo, Unit) { repo.categories() }
    /** The category being edited; null means the form adds a new one. */
    var editing by remember { mutableStateOf<Category?>(null) }
    var name by remember { mutableStateOf("") }
    var color by remember { mutableStateOf("slate") }
    var error by remember { mutableStateOf<String?>(null) }
    var confirmDelete by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    fun edit(category: Category?) {
        editing = category
        name = category?.name ?: ""
        color = category?.color ?: "slate"
        confirmDelete = false
    }

    fun run(block: suspend () -> Unit) {
        error = null
        scope.launch {
            try {
                block()
                edit(null)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = describe(e)
            }
        }
    }

    Sheet("Categories", onDismiss) {
        val all = categories.data.orEmpty()
        if (categories.data != null && all.isEmpty()) {
            Text("No categories yet. A category on a goal covers all of its sub-goals.", style = Type.bodySmall)
        }
        Column {
            all.forEach { c ->
                Row(
                    Modifier.fillMaxWidth().clickable { edit(c) }.padding(vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Box(Modifier.size(14.dp).background(categoryColors[c.color] ?: noCategory, CircleShape))
                    Text(c.name, style = Type.body.copy(color = if (c.archived) Tokens.text3 else Tokens.text), modifier = Modifier.weight(1f))
                    Text(if (c.archived) "archived" else "edit", style = Type.label)
                }
            }
        }
        LTextField(if (editing == null) "New category" else "Rename", name, { name = it })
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
        ErrorNote(error ?: categories.error)
        val target = editing
        LButton(
            if (target == null) "Add category" else "Save",
            {
                run {
                    if (target == null) repo.createCategory(name.trim(), color)
                    else repo.updateCategory(target.id, buildJsonObject { put("name", name.trim()); put("color", color) })
                }
            },
            Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = name.isNotBlank(),
        )
        if (target != null) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                LButton("Cancel", { edit(null) }, Modifier.weight(1f))
                LButton(
                    if (target.archived) "Unarchive" else "Archive",
                    { run { repo.updateCategory(target.id, buildJsonObject { put("archived", !target.archived) }) } },
                    Modifier.weight(1f),
                )
            }
            LButton(
                if (confirmDelete) "Tap again to delete. Goals and entries lose it." else "Delete category",
                { if (!confirmDelete) confirmDelete = true else run { repo.deleteCategory(target.id) } },
                Modifier.fillMaxWidth(), variant = if (confirmDelete) Variant.Danger else Variant.Ghost,
            )
        }
    }
}
