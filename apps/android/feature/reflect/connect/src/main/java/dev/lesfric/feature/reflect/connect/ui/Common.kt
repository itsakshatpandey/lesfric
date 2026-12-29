package dev.lesfric.feature.reflect.connect.ui

import dev.lesfric.core.network.keepShowing
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.ui.Pill
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.feature.reflect.connect.data.ConnectRepository
import dev.lesfric.feature.reflect.connect.domain.initials
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

internal class Loaded<T>(
    val data: T?,
    val error: String?,
    /** Whether [data] is what the server says now, not only what it said last time. */
    val checked: Boolean,
    val retry: () -> Unit,
)

/**
 * Shows what [fetch] came to last time, then what it comes to now, and again after every write.
 * [fresh] is for a form that must not start from an old copy: it waits for the server.
 */
@Composable
internal fun <T> load(repo: ConnectRepository, key: Any?, fresh: Boolean = false, fetch: suspend () -> T): Loaded<T> {
    val revision by repo.revision.collectAsState()
    var data by remember(key) { mutableStateOf<T?>(null) }
    var error by remember(key) { mutableStateOf<String?>(null) }
    var checked by remember(key) { mutableStateOf(false) }
    var attempt by remember { mutableIntStateOf(0) }
    LaunchedEffect(key, revision, attempt) {
        keepShowing(fetch, { data = it }, {
            error = it
            if (it == null) checked = true
        }, fresh)
    }
    return Loaded(data, error, checked) { attempt++ }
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

/** The current time, updated every [everyMs]. */
@Composable
internal fun rememberNow(everyMs: Long): Long {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(everyMs) {
        while (true) {
            now = System.currentTimeMillis()
            delay(everyMs)
        }
    }
    return now
}

@Composable
internal fun Avatar(name: String, size: Dp = 42.dp) {
    Box(Modifier.size(size).background(Tokens.signal, CircleShape), contentAlignment = Alignment.Center) {
        Text(initials(name), style = Type.label.copy(color = Tokens.onSignal, fontSize = (size.value * 0.34f).sp, lineHeight = (size.value * 0.5f).sp))
    }
}

@Composable
internal fun Chip(text: String, on: Boolean, onClick: () -> Unit) {
    Row(
        Modifier.heightIn(min = 42.dp)
            .background(if (on) Tokens.signal else Tokens.surface, Pill)
            .border(1.dp, if (on) Tokens.signal else Tokens.line, Pill)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(text, style = Type.bodySmall.copy(color = if (on) Tokens.onSignal else Tokens.text, fontWeight = Type.heading.fontWeight))
    }
}
