package dev.lesfric.core.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.Menu
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

/** Exclusive options behind one small pill, for a row that has other things in it too. */
@Composable
fun Pick(label: String, options: List<String>, selected: String, onSelect: (String) -> Unit, modifier: Modifier = Modifier) {
    var open by remember { mutableStateOf(false) }
    val source = remember { MutableInteractionSource() }
    Box(modifier) {
        Row(
            Modifier.bouncy(source).heightIn(min = 44.dp).card(Tokens.surface, Pill)
                .clickable(source, indication = null) { open = true }
                .semantics { contentDescription = "$label: $selected" }
                .padding(start = 16.dp, end = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(selected.replaceFirstChar { it.uppercase() }, style = Type.bodySmall.copy(color = Tokens.text, fontWeight = Type.heading.fontWeight), maxLines = 1)
            Icon(Icons.Rounded.KeyboardArrowDown, null, Modifier.size(20.dp), tint = Tokens.text2)
        }
        DropdownMenu(open, { open = false }, shape = Shape, containerColor = Tokens.raised) {
            options.forEach { option ->
                DropdownMenuItem(
                    text = {
                        Text(
                            option.replaceFirstChar { it.uppercase() },
                            style = Type.body.copy(fontWeight = if (option == selected) Type.heading.fontWeight else Type.body.fontWeight),
                        )
                    },
                    onClick = {
                        open = false
                        onSelect(option)
                    },
                )
            }
        }
    }
}

/**
 * One row that says what is being looked at, with arrows to what is before and after it.
 * Null arrows are left out. [end] is for a [Pick].
 */
@Composable
fun StepRow(
    title: String,
    about: String?,
    onBack: (() -> Unit)?,
    onNext: (() -> Unit)?,
    modifier: Modifier = Modifier,
    canGoNext: Boolean = true,
    onTitle: (() -> Unit)? = null,
    end: @Composable RowScope.() -> Unit = {},
) {
    Row(modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
        if (onBack != null) IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowLeft, "Before", onBack)
        androidx.compose.foundation.layout.Column(
            Modifier.weight(1f).then(if (onTitle != null) Modifier.clickable(onClick = onTitle) else Modifier).padding(horizontal = 6.dp),
            horizontalAlignment = if (onBack != null) Alignment.CenterHorizontally else Alignment.Start,
        ) {
            Text(title, style = Type.heading, textAlign = if (onBack != null) TextAlign.Center else TextAlign.Start, maxLines = if (about == null) 2 else 1, overflow = TextOverflow.Ellipsis)
            if (about != null) Text(about, style = Type.label, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (onNext != null) {
            IconTap(Icons.AutoMirrored.Rounded.KeyboardArrowRight, "After", { if (canGoNext) onNext() }, filled = canGoNext)
        }
        end()
    }
}

/** Opens the side menu. The app provides it; the title of each section shows it. */
val LocalSideMenu = staticCompositionLocalOf<(() -> Unit)?> { null }

@Composable
fun SideMenuButton(modifier: Modifier = Modifier) {
    LocalSideMenu.current?.let { IconTap(Icons.Rounded.Menu, "Menu", it, modifier) }
}
