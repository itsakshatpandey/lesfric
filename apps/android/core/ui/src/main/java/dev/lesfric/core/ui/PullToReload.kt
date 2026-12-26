package dev.lesfric.core.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Velocity
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.sign

private const val HOLD_MS = 600L

private class Pull(private val scope: CoroutineScope, private val far: Float, private val reload: () -> Unit) : NestedScrollConnection {
    var message by mutableStateOf<String?>(null)
        private set
    private var distance = 0f
    private var timer: Job? = null
    private var done = false

    private fun cancel() {
        timer?.cancel()
        timer = null
        if (!done) message = null
    }

    fun release() {
        cancel()
        distance = 0f
        if (done) {
            done = false
            scope.launch {
                delay(400)
                message = null
            }
        }
    }

    override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
        // Going back the other way takes the pull back.
        if (source == NestedScrollSource.UserInput && distance != 0f && available.y != 0f && sign(available.y) != sign(distance)) {
            distance = if (abs(available.y) >= abs(distance)) 0f else distance + available.y
            if (abs(distance) < far) cancel()
        }
        return Offset.Zero
    }

    override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
        // What is left over is a pull past the top or the bottom.
        if (source != NestedScrollSource.UserInput || available.y == 0f || done) return Offset.Zero
        distance += available.y
        if (abs(distance) >= far && timer == null) {
            message = "Keep holding to reload"
            timer = scope.launch {
                delay(HOLD_MS)
                done = true
                message = "Reloading…"
                reload()
            }
        }
        return Offset.Zero
    }

    override suspend fun onPreFling(available: Velocity): Velocity {
        release()
        return Velocity.Zero
    }
}

/** Pull past the top or the bottom of a screen and hold, to fetch everything again. */
@Composable
fun PullToReload(onReload: () -> Unit, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val scope = rememberCoroutineScope()
    val far = with(LocalDensity.current) { 110.dp.toPx() }
    val latest by rememberUpdatedState(onReload)
    val pull = remember(far) { Pull(scope, far) { latest() } }
    Box(
        modifier.nestedScroll(pull).pointerInput(pull) {
            // Lifting the finger always ends the pull, however the scroll itself ended.
            awaitPointerEventScope {
                while (true) {
                    if (awaitPointerEvent(PointerEventPass.Initial).changes.none { it.pressed }) pull.release()
                }
            }
        },
    ) {
        content()
        pull.message?.let {
            Text(
                it,
                style = Type.label.copy(color = Tokens.onSignal),
                modifier = Modifier.align(Alignment.TopCenter).statusBarsPadding().padding(top = 8.dp)
                    .card(Tokens.signal, Pill).padding(horizontal = 16.dp, vertical = 8.dp),
            )
        }
    }
}
