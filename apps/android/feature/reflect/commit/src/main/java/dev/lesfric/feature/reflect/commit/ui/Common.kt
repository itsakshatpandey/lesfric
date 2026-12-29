package dev.lesfric.feature.reflect.commit.ui

import dev.lesfric.core.network.keepShowing
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.MoreVert
import dev.lesfric.core.ui.IconTap

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.ApiError
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Shape
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.feature.reflect.commit.data.CommitRepository
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive

internal class Loaded<T>(val data: T?, val error: String?, val retry: () -> Unit)

/**
 * Shows what [fetch] came to last time, then what it comes to now, and again after every write.
 * [fresh] is for a form that must not start from an old copy: it waits for the server.
 */
@Composable
internal fun <T> load(repo: CommitRepository, key: Any?, fresh: Boolean = false, fetch: suspend () -> T): Loaded<T> {
    val revision by repo.revision.collectAsState()
    var data by remember(key) { mutableStateOf<T?>(null) }
    var error by remember(key) { mutableStateOf<String?>(null) }
    var attempt by remember { mutableIntStateOf(0) }
    LaunchedEffect(key, revision, attempt) {
        keepShowing(fetch, { data = it }, { error = it }, fresh)
    }
    return Loaded(data, error) { attempt++ }
}

/** Shows a write failure. For deadline conflicts it lists what is in the way and offers the fix. */
@Composable
internal fun WriteError(error: Throwable?, onClamp: (() -> Unit)? = null) {
    if (error == null) return
    val conflicts = (error as? ApiError)?.takeIf { it.code == "DEADLINE_CONFLICT" }
        ?.let { (it.details as? JsonObject)?.get("conflicts") as? JsonArray }
    if (conflicts == null) {
        ErrorNote(error.displayMessage())
        return
    }
    Column(
        Modifier.fillMaxWidth().border(1.dp, Tokens.warn, Shape).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text("This doesn't fit the deadlines:", style = Type.bodySmall.copy(color = Tokens.text))
        conflicts.forEach {
            val o = it as JsonObject
            Text("${o["name"]?.jsonPrimitive?.content}  ·  ${o["deadline"]?.jsonPrimitive?.content}", style = Type.mono)
        }
        if (onClamp != null) LButton("Pull in and save", onClamp)
    }
}

internal class Action(val label: String, val danger: Boolean = false, val run: () -> Unit)

@Composable
internal fun OverflowMenu(description: String, actions: List<Action>) {
    var open by remember { mutableStateOf(false) }
    Box {
        IconTap(Icons.Rounded.MoreVert, description, { open = true })
        DropdownMenu(open, { open = false }, shape = Shape, containerColor = Tokens.raised) {
            actions.forEach { action ->
                DropdownMenuItem(
                    text = { Text(action.label, style = Type.body.copy(color = if (action.danger) Tokens.danger else Tokens.text)) },
                    onClick = {
                        open = false
                        action.run()
                    },
                )
            }
        }
    }
}

