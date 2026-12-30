package dev.lesfric.core.ui

import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.unit.Velocity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Forms open in a bottom sheet: easier to reach on a phone than a centred dialog. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Sheet(title: String, onDismiss: () -> Unit, content: @Composable () -> Unit) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        shape = androidx.compose.foundation.shape.RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp),
        containerColor = Tokens.bg,
        scrimColor = androidx.compose.ui.graphics.Color.Black.copy(alpha = 0.32f),
        dragHandle = null,
    ) {
        Column(
            Modifier
                // A form must not close because a scroll ran past its end, so no drag or fling
                // reaches the sheet. Back, a tap outside and Cancel still close it.
                .fillMaxWidth()
                .nestedScroll(KeepLeftoverScroll)
                .draggable(rememberDraggableState {}, Orientation.Vertical)
                .verticalScroll(rememberScrollState()).imePadding().navigationBarsPadding()
                .padding(horizontal = 20.dp, vertical = 18.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Text(title, style = Type.title.copy(fontSize = 27.sp, lineHeight = 32.sp))
            content()
        }
    }
}

/** Two buttons at the end of a form, Cancel and the main action. */
@Composable
fun SheetActions(
    confirm: String,
    onConfirm: () -> Unit,
    onCancel: () -> Unit,
    variant: Variant = Variant.Primary,
    enabled: Boolean = true,
) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        LButton("Cancel", onCancel, Modifier.weight(1f))
        LButton(confirm, onConfirm, Modifier.weight(1f), variant = variant, enabled = enabled)
    }
}

@Composable
fun ConfirmDialog(title: String, onDismiss: () -> Unit, confirm: @Composable () -> Unit, body: @Composable () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        confirmButton = confirm,
        dismissButton = { LButton("Cancel", onDismiss, variant = Variant.Ghost) },
        title = { Text(title, style = Type.heading) },
        text = body,
        shape = Shape,
        containerColor = Tokens.surface,
    )
}

/** Takes whatever vertical scroll the form didn't use. */
private val KeepLeftoverScroll = object : NestedScrollConnection {
    override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource) = Offset(0f, available.y)

    override suspend fun onPostFling(consumed: Velocity, available: Velocity) = Velocity(0f, available.y)
}
