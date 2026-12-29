package dev.lesfric.feature.reflect.chronicle.ui

import dev.lesfric.core.network.keepShowing
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import dev.lesfric.core.network.ApiError
import dev.lesfric.core.network.displayMessage
import dev.lesfric.feature.reflect.chronicle.data.ChronicleRepository
import kotlinx.coroutines.delay

internal class Loaded<T>(val data: T?, val error: String?, val retry: () -> Unit)

/**
 * Shows what [fetch] came to last time, then what it comes to now, and again after every write.
 * [fresh] is for a form that must not start from an old copy: it waits for the server.
 */
@Composable
internal fun <T> load(repo: ChronicleRepository, key: Any?, fresh: Boolean = false, fetch: suspend () -> T): Loaded<T> {
    val revision by repo.revision.collectAsState()
    var data by remember(key) { mutableStateOf<T?>(null) }
    var error by remember(key) { mutableStateOf<String?>(null) }
    var attempt by remember { mutableIntStateOf(0) }
    LaunchedEffect(key, revision, attempt) {
        keepShowing(fetch, { data = it }, { error = it }, fresh)
    }
    return Loaded(data, error) { attempt++ }
}

/** The current time, updated every [everyMs] while [active]. */
@Composable
internal fun rememberNow(everyMs: Long, active: Boolean = true): Long {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(everyMs, active) {
        now = System.currentTimeMillis()
        while (active) {
            delay(everyMs)
            now = System.currentTimeMillis()
        }
    }
    return now
}

/** Muted on purpose: the app is black and white, and these are its only colours. */
internal val categoryColors = mapOf(
    "slate" to Color(0xFF7C8591),
    "blue" to Color(0xFF6F8FB5),
    "teal" to Color(0xFF5F9E9A),
    "green" to Color(0xFF7F9F74),
    "amber" to Color(0xFFC3A15C),
    "orange" to Color(0xFFC9855F),
    "rose" to Color(0xFFBF7A8A),
    "violet" to Color(0xFF9283B5),
)

internal val noCategory = Color(0xFFC4C7CC)

internal fun describe(e: Throwable): String = when ((e as? ApiError)?.reason) {
    "TIMER_TOO_LONG" -> "The running timer is over 24 hours old. Stop it first and say when it ended."
    else -> e.displayMessage()
}
