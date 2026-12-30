package dev.lesfric.core.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

/**
 * The units to look at, with arrows to the periods before and after. `onStep` is null when the
 * chosen unit has nothing to step through.
 */
@Composable
fun PeriodPicker(
    units: List<String>,
    unit: String,
    label: String,
    canGoNext: Boolean,
    onUnit: (String) -> Unit,
    onStep: ((Int) -> Unit)?,
) {
    if (LocalFixedWeek.current != null) return
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Segmented(units, unit, onUnit)
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            if (onStep != null) LButton("‹", { onStep(-1) })
            Text(label, style = Type.bodySmall, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
            if (onStep != null) LButton("›", { onStep(1) }, enabled = canGoNext)
        }
    }
}
