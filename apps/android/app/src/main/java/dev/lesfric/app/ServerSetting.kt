package dev.lesfric.app

import android.content.Context
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.ServerAddress
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.SheetActions
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant

private const val PREFS = "server"
private const val KEY = "address"

/** Applies the server address saved on this phone, if there is one. */
fun loadServerAddress(context: Context) {
    ServerAddress.set(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null).orEmpty())
}

/** Shows which server the app talks to, and lets it be changed. */
@Composable
internal fun ServerSetting(modifier: Modifier = Modifier, onChanged: () -> Unit) {
    val context = LocalContext.current
    var shown by remember { mutableStateOf(ServerAddress.current()) }
    var open by remember { mutableStateOf(false) }
    Box(modifier.navigationBarsPadding().padding(8.dp)) {
        LButton("Server: ${shown ?: "default"}", { open = true }, variant = Variant.Ghost)
    }
    if (!open) return
    var text by remember { mutableStateOf(shown.orEmpty()) }
    var error by remember { mutableStateOf<String?>(null) }
    Sheet("Server", { open = false }) {
        Text("Your computer’s address on this wifi, with pnpm dev running on it. Leave it empty for the built-in address.", style = Type.bodySmall)
        LTextField("Address", text, { text = it }, placeholder = "192.168.1.20:4000")
        ErrorNote(error)
        SheetActions("Save", {
            if (ServerAddress.set(text)) {
                shown = ServerAddress.current()
                context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, shown.orEmpty()).apply()
                open = false
                onChanged()
            } else {
                error = "That doesn’t look like an address. Try something like 192.168.1.20:4000"
            }
        }, { open = false })
    }
}
