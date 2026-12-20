@file:OptIn(ExperimentalLayoutApi::class)

package dev.lesfric.feature.reflect.capture.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.DateField
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.LocalPeopleSlots
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.feature.reflect.capture.data.CaptureRepository
import dev.lesfric.feature.reflect.capture.data.Feeling
import dev.lesfric.feature.reflect.capture.data.FeelingType
import dev.lesfric.feature.reflect.capture.data.Thought
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

@Composable
internal fun Chip(text: String, on: Boolean, onClick: () -> Unit, color: String? = null) {
    Row(
        Modifier.heightIn(min = 42.dp)
            .background(if (on) Tokens.signal else Tokens.surface, Pill)
            .border(1.dp, if (on) Tokens.signal else Tokens.line, Pill)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (color != null) Dot(color, 12.dp)
        Text(text, style = Type.bodySmall.copy(color = if (on) Tokens.onSignal else Tokens.text, fontWeight = Type.heading.fontWeight))
    }
}

internal fun Starter.body(): JsonObject = buildJsonObject {
    put("name", name)
    put("color", color)
    put("tone", tone)
}

/** Name, colour and tone of one of the user's feelings. */
@Composable
internal fun FeelingTypeSheet(
    repo: CaptureRepository,
    type: FeelingType?,
    onDismiss: () -> Unit,
    onSaved: (FeelingType) -> Unit = {},
) {
    var name by remember { mutableStateOf(type?.name ?: "") }
    var color by remember { mutableStateOf(type?.color ?: swatches.first()) }
    var tone by remember { mutableIntStateOf(type?.tone ?: 0) }
    val action = rememberAction()
    Sheet(if (type == null) "New feeling" else "Edit feeling", onDismiss) {
        LTextField("Name", name, { name = it }, placeholder = "Inspired")
        Label("Colour")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            swatches.forEach { hex ->
                Box(
                    Modifier.size(44.dp)
                        .border(2.dp, if (hex.equals(color, ignoreCase = true)) Tokens.signal else Tokens.bg, CircleShape)
                        .clickable { color = hex }
                        .semantics { contentDescription = "Colour $hex" },
                    contentAlignment = Alignment.Center,
                ) { Dot(hex, 34.dp) }
            }
        }
        Label("How does it usually feel?")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            tones.forEach { (value, label) -> Chip(label, value == tone, { tone = value }) }
        }
        ErrorNote(action.error)
        SheetActions(
            if (type == null) "Add feeling" else "Save",
            {
                var saved: FeelingType? = null
                action.run(then = {
                    saved?.let(onSaved)
                    onDismiss()
                }) {
                    saved = repo.saveFeelingType(type?.id, buildJsonObject {
                        put("name", name.trim())
                        put("color", color)
                        put("tone", tone)
                    })
                }
            },
            onDismiss, enabled = !action.busy && name.isNotBlank(),
        )
    }
}

