package dev.lesfric.app

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Label
import dev.lesfric.core.ui.Segmented
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.ThemeSetting
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.feature.identity.data.AuthRepository
import dev.lesfric.feature.identity.data.User
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.time.ZoneId

/** The person's initial. Opens their profile, the theme and sign out. */
@Composable
fun ProfileButton(auth: AuthRepository, user: User) {
    var open by remember { mutableStateOf(false) }
    Box(
        Modifier.size(44.dp).background(Tokens.signal, CircleShape).clickable { open = true }
            .semantics { contentDescription = "Profile" },
        contentAlignment = Alignment.Center,
    ) {
        Text(user.displayName.take(1).uppercase(), style = Type.heading.copy(color = Tokens.onSignal))
    }
    if (open) ProfileSheet(auth, user) { open = false }
}

@Composable
private fun ProfileSheet(auth: AuthRepository, user: User, onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var name by remember { mutableStateOf(user.displayName) }
    var zone by remember { mutableStateOf(user.timezone) }
    var current by remember { mutableStateOf("") }
    var next by remember { mutableStateOf("") }
    var message by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    fun run(done: String, block: suspend () -> Unit) {
        busy = true
        message = null
        error = null
        scope.launch {
            try {
                block()
                message = done
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.displayMessage()
            } finally {
                busy = false
            }
        }
    }

    Sheet("Profile", onDismiss) {
        Text(user.email, style = Type.bodySmall)
        LTextField("Name", name, { name = it })
        val zones = remember(user.timezone) {
            (ZoneId.getAvailableZoneIds().filter { "/" in it } + user.timezone + "UTC").distinct().sorted().map { it to it }
        }
        Choice("Timezone", zones, zone) { zone = it }
        LButton("Save profile", { run("Profile saved") { auth.updateProfile(name, zone) } }, variant = Variant.Primary, enabled = !busy && name.isNotBlank())

        Label("Theme")
        Segmented(listOf("light", "dark"), if (Tokens.dark) "dark" else "light", { ThemeSetting.set(context, it == "dark") })

        Label("Change password")
        LTextField("Current password", current, { current = it }, password = true)
        LTextField("New password (10 characters or more)", next, { next = it }, password = true)
        LButton("Change password", {
            run("Password changed. Your other devices are signed out.") {
                auth.changePassword(current, next)
                current = ""
                next = ""
            }
        }, enabled = !busy && current.isNotEmpty() && next.length >= 10)

        message?.let { Text(it, style = Type.bodySmall.copy(color = Tokens.text)) }
        ErrorNote(error)
        LButton("Sign out", { scope.launch { auth.logout() } }, variant = Variant.Danger)
    }
}
