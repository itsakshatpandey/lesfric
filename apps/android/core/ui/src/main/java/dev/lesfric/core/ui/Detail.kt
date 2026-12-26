package dev.lesfric.core.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/**
 * An existing record, read in full. It opens before the form does, so looking at something never
 * means opening it for editing.
 */
@Composable
fun ViewSheet(title: String, onEdit: () -> Unit, onDismiss: () -> Unit, content: @Composable () -> Unit) {
    Sheet(title, onDismiss) {
        content()
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            LButton("Close", onDismiss, Modifier.weight(1f))
            LButton("Edit", onEdit, Modifier.weight(1f), variant = Variant.Primary)
        }
    }
}

/** A labelled fact. Nothing is shown when there is no value. */
@Composable
fun Fact(label: String, value: String?) {
    if (value.isNullOrBlank()) return
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Label(label)
        Text(value, style = Type.body)
    }
}

/** Longer text, such as a summary or a description, kept in its own paragraphs. */
@Composable
fun Prose(label: String, text: String?) {
    if (text.isNullOrBlank()) return
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Label(label)
        Text(text.trim(), style = Type.body, modifier = Modifier.padding(top = 2.dp))
    }
}
