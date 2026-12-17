package dev.lesfric.feature.identity.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.dotGrid
import kotlinx.coroutines.launch
import java.time.ZoneId

/** A small goal tree drawn as the header art: three levels, one lit path. */
@Composable
private fun TreeArt(modifier: Modifier) {
    Canvas(modifier) {
        val w = 0.25f * size.width
        val h = 30.dp.toPx()
        val rows = listOf(0.12f, 0.45f, 0.78f).map { it * size.height }
        val nodes = listOf(0.5f to 0, 0.27f to 1, 0.73f to 1, 0.14f to 2, 0.4f to 2, 0.73f to 2)
        val edges = listOf(0 to 1, 0 to 2, 1 to 3, 1 to 4, 2 to 5)
        val lit = setOf(0, 1, 4)
        fun at(i: Int) = Offset(nodes[i].first * size.width, rows[nodes[i].second])
        edges.forEach { (a, b) ->
            val p = at(a).copy(y = at(a).y + h / 2)
            val c = at(b).copy(y = at(b).y - h / 2)
            val mid = (p.y + c.y) / 2
            val path = Path().apply { moveTo(p.x, p.y); cubicTo(p.x, mid, c.x, mid, c.x, c.y) }
            drawPath(path, if (a in lit && b in lit) Tokens.signal else Tokens.lineStrong, style = Stroke(1.2.dp.toPx()))
        }
        nodes.indices.forEach { i ->
            val c = at(i)
            val tl = Offset(c.x - w / 2, c.y - h / 2)
            drawRoundRect(Tokens.surface, tl, Size(w, h), CornerRadius(3.dp.toPx()))
            drawRoundRect(if (i in lit) Tokens.signal else Tokens.lineStrong, tl, Size(w, h), CornerRadius(3.dp.toPx()), style = Stroke(1.dp.toPx()))
        }
    }
}

@Composable
private fun AuthLayout(title: String, footer: @Composable () -> Unit, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxSize().background(Tokens.bg).safeDrawingPadding().imePadding().verticalScroll(rememberScrollState())) {
        Box(Modifier.fillMaxWidth().height(190.dp).dotGrid(24.dp.value * 2.6f)) {
            TreeArt(Modifier.fillMaxSize().padding(horizontal = 24.dp, vertical = 18.dp))
        }
        Column(Modifier.padding(horizontal = 24.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Text("LESFRIC", style = Type.label.copy(color = Tokens.signal, letterSpacing = Type.label.letterSpacing * 1.6f))
            Text(title, style = Type.title)
            content()
            footer()
        }
    }
}

@Composable
private fun SwitchLink(prompt: String, action: String, onClick: () -> Unit) {
    Row {
        Text("$prompt ", style = Type.bodySmall)
        Text(action, style = Type.bodySmall.copy(color = Tokens.text, textDecoration = TextDecoration.Underline), modifier = Modifier.clickable(onClick = onClick))
    }
}

@Composable
fun LoginScreen(onLogin: suspend (email: String, password: String) -> Unit, onRegister: () -> Unit) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    AuthLayout("Sign in", footer = { SwitchLink("No account yet?", "Create one", onRegister) }) {
        LTextField("Email", email, { email = it }, keyboardType = KeyboardType.Email)
        LTextField("Password", password, { password = it }, password = true)
        ErrorNote(error)
        LButton(if (busy) "Signing in…" else "Sign in", {
            busy = true
            error = null
            scope.launch {
                try {
                    onLogin(email, password)
                } catch (e: Exception) {
                    error = e.displayMessage()
                    busy = false
                }
            }
        }, Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = !busy && email.isNotBlank() && password.isNotEmpty())
    }
}

@Composable
fun RegisterScreen(
    onRegister: suspend (email: String, password: String, name: String, timezone: String) -> Unit,
    onLogin: () -> Unit,
) {
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var timezone by remember { mutableStateOf(ZoneId.systemDefault().id) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    AuthLayout("Create an account", footer = { SwitchLink("Already have one?", "Sign in", onLogin) }) {
        LTextField("Name", name, { name = it })
        LTextField("Email", email, { email = it }, keyboardType = KeyboardType.Email)
        LTextField("Password, 10 characters or more", password, { password = it }, password = true)
        LTextField("Timezone", timezone, { timezone = it })
        ErrorNote(error)
        LButton(if (busy) "Creating…" else "Create account", {
            busy = true
            error = null
            scope.launch {
                try {
                    onRegister(email, password, name, timezone)
                } catch (e: Exception) {
                    error = e.displayMessage()
                    busy = false
                }
            }
        }, Modifier.fillMaxWidth(), variant = Variant.Primary, enabled = !busy && name.isNotBlank() && email.isNotBlank() && password.isNotEmpty())
    }
}
