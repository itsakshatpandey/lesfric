package dev.lesfric.feature.reflect.capture.ui

import dev.lesfric.core.network.keepShowing
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import dev.lesfric.core.network.displayMessage
import dev.lesfric.feature.reflect.capture.data.CaptureRepository
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlin.math.floor

internal class Loaded<T>(val data: T?, val error: String?)

/**
 * Shows what [fetch] came to last time, then what it comes to now, and again after every write.
 * [fresh] is for a form that must not start from an old copy: it waits for the server.
 */
@Composable
internal fun <T> load(repo: CaptureRepository, key: Any?, fresh: Boolean = false, fetch: suspend () -> T): Loaded<T> {
    val revision by repo.revision.collectAsState()
    var data by remember(key) { mutableStateOf<T?>(null) }
    var error by remember(key) { mutableStateOf<String?>(null) }
    LaunchedEffect(key, revision) {
        keepShowing(fetch, { data = it }, { error = it }, fresh)
    }
    return Loaded(data, error)
}

/** One write at a time, with its error kept for the form to show. */
internal class Action(private val scope: CoroutineScope) {
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<String?>(null)

    fun run(then: () -> Unit = {}, block: suspend () -> Unit) {
        if (busy) return
        busy = true
        error = null
        scope.launch {
            try {
                block()
                then()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.displayMessage()
            } finally {
                busy = false
            }
        }
    }
}

@Composable
internal fun rememberAction(): Action {
    val scope = rememberCoroutineScope()
    return remember { Action(scope) }
}

internal fun colorOf(hex: String): Color = Color(android.graphics.Color.parseColor(hex))

@Composable
internal fun Dot(hex: String, size: Dp) {
    Box(Modifier.size(size).background(colorOf(hex), CircleShape))
}

internal val swatches = listOf(
    "#7f9f74", "#5f9e9a", "#6f8fb5", "#9283b5", "#bf7a8a", "#d9787c",
    "#c9855f", "#c3a15c", "#a38b73", "#7c8591", "#4f6d7a", "#2b2b2b",
)

internal val tones = listOf(
    -4 to "Awful", -3 to "Bad", -2 to "Low", -1 to "Meh", 0 to "Neutral",
    1 to "Okay", 2 to "Good", 3 to "Great", 4 to "Amazing",
)

/** A tone as a number: +2, 0, −3. */
internal fun toneNumber(tone: Int): String = if (tone > 0) "+$tone" else "$tone".replace('-', '−')

/** The nearest word for an average tone. */
internal fun toneLabel(average: Double): String {
    val rounded = floor(average + 0.5).toInt()
    return tones.firstOrNull { it.first == rounded }?.second ?: "Neutral"
}

internal class Starter(val name: String, val color: String, val tone: Int)

/** Offered while the user has no feelings of their own yet. */
internal val starterFeelings = listOf(
    Starter("Joy", "#c3a15c", 4),
    Starter("Nice", "#7f9f74", 2),
    Starter("At ease", "#5f9e9a", 2),
    Starter("Grateful", "#9283b5", 4),
    Starter("Neutral", "#7c8591", 0),
    Starter("Awkward", "#bf7a8a", -2),
    Starter("Drained", "#6f8fb5", -2),
    Starter("Irritated", "#c9855f", -4),
    Starter("Hurt", "#d9787c", -4),
)
