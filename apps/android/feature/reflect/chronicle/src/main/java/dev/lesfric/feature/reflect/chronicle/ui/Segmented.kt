package dev.lesfric.feature.reflect.chronicle.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.card

/** A few exclusive views in one track, with the black pill sliding between them. */
@Composable
internal fun Segmented(options: List<String>, selected: String, onSelect: (String) -> Unit, modifier: Modifier = Modifier) {
    BoxWithConstraints(modifier.fillMaxWidth().height(48.dp).card(Tokens.surface, Pill).padding(4.dp)) {
        val width = maxWidth / options.size
        val x by animateDpAsState(width * options.indexOf(selected), spring(dampingRatio = 0.7f, stiffness = Spring.StiffnessMediumLow), label = "segment")
        Box(Modifier.offset(x = x).width(width).fillMaxHeight().background(Tokens.signal, Pill))
        Row {
            options.forEach { option ->
                val ink by animateColorAsState(if (option == selected) Tokens.onSignal else Tokens.text2, tween(240), label = "segmentText")
                Box(
                    Modifier.width(width).fillMaxHeight()
                        .clickable(remember { MutableInteractionSource() }, indication = null) { onSelect(option) }
                        .semantics { contentDescription = "Show $option" },
                    contentAlignment = Alignment.Center,
                ) {
                    Text(option.replaceFirstChar { it.uppercase() }, style = Type.bodySmall.copy(color = ink, fontWeight = Type.heading.fontWeight), maxLines = 1)
                }
            }
        }
    }
}
