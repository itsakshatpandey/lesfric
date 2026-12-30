package dev.lesfric.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

@Composable
fun IconTap(icon: ImageVector, description: String, onClick: () -> Unit, modifier: Modifier = Modifier, filled: Boolean = true) {
    val source = remember { MutableInteractionSource() }
    Box(
        modifier.size(48.dp).bouncy(source).padding(3.dp)
            .background(if (filled) Tokens.raised else Color.Transparent, CircleShape)
            .clickable(source, indication = null, onClick = onClick).semantics { contentDescription = description },
        contentAlignment = Alignment.Center,
    ) { Icon(icon, null, Modifier.size(22.dp), tint = Tokens.text) }
}

/** A row of exclusive options. */
@Composable
fun Choice(
    label: String,
    options: List<Pair<String, String>>,
    selected: String,
    /** Shown greyed out, and can't be picked. */
    disabled: Set<String> = emptySet(),
    onSelect: (String) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Label(label)
        var open by remember { mutableStateOf(false) }
        Box {
            Row(
                Modifier.fillMaxWidth().heightIn(min = 48.dp).background(Tokens.surface, FieldShape).border(1.dp, Tokens.lineStrong, FieldShape)
                    .clickable { open = true }.padding(horizontal = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(options.first { it.first == selected }.second.trimStart { it == '\u00A0' }, style = Type.body, modifier = Modifier.weight(1f))
                Icon(Icons.Rounded.KeyboardArrowDown, null, tint = Tokens.text2)
            }
            DropdownMenu(open, { open = false }, shape = FieldShape, containerColor = Tokens.surface) {
                options.forEach { (value, text) ->
                    val off = value in disabled
                    DropdownMenuItem(
                        text = { Text(text, style = if (off) Type.body.copy(color = Tokens.text2.copy(alpha = 0.5f)) else Type.body) },
                        enabled = !off,
                        onClick = {
                            open = false
                            onSelect(value)
                        },
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DateField(label: String, value: String?, onChange: (String?) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Label(label)
        Row(
            Modifier.fillMaxWidth().heightIn(min = 48.dp).background(Tokens.surface, FieldShape).border(1.dp, Tokens.lineStrong, FieldShape)
                .clickable { open = true }.padding(start = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(value ?: "No date", style = Type.mono.copy(color = if (value == null) Tokens.text3 else Tokens.text), modifier = Modifier.weight(1f))
            if (value != null) IconTap(Icons.Rounded.Close, "Clear date", { onChange(null) }, filled = false)
        }
    }
    if (open) {
        val state = rememberDatePickerState(
            initialSelectedDateMillis = value?.let { LocalDate.parse(it).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli() },
        )
        DatePickerDialog(
            onDismissRequest = { open = false },
            shape = Shape,
            confirmButton = {
                LButton("Set", {
                    state.selectedDateMillis?.let { onChange(Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString()) }
                    open = false
                }, variant = Variant.Primary)
            },
            dismissButton = { LButton("Cancel", { open = false }, variant = Variant.Ghost) },
        ) { DatePicker(state) }
    }
}
