package dev.lesfric.app

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.feature.collect.Collect
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Tokens
import dev.lesfric.feature.identity.data.SessionState
import dev.lesfric.feature.identity.ui.LoginScreen
import dev.lesfric.feature.identity.ui.RegisterScreen
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable

@Serializable internal data object Login
@Serializable internal data object Register

@Composable
fun Root(container: AppContainer) {
    val session by container.auth.state.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { container.auth.restore() }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    LaunchedEffect(session) {
        if (session == SessionState.SignedOut) {
            container.chronicle.clearTimer()
            Collect.stop(context)
            TimerNotification.sync(context, null)
        }
    }
    Box(Modifier.fillMaxSize().background(Tokens.bg)) {
        when (val s = session) {
            SessionState.Loading -> Unit
            is SessionState.Failed -> {
                Failed(s.message) { container.auth.restore() }
                ServerSetting(Modifier.align(Alignment.BottomCenter)) { scope.launch { container.auth.restore() } }
            }
            SessionState.SignedOut -> {
                AuthFlow(container)
                ServerSetting(Modifier.align(Alignment.BottomCenter)) {}
            }
            is SessionState.SignedIn -> SignedIn(container, s.user)
        }
    }
}

@Composable
private fun Failed(message: String, retry: suspend () -> Unit) {
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterVertically)) {
        ErrorNote(message)
        LButton("Try again", { scope.launch { retry() } })
    }
}

@Composable
private fun AuthFlow(container: AppContainer) {
    val nav = rememberNavController()
    NavHost(nav, startDestination = Login) {
        composable<Login> {
            LoginScreen(onLogin = container.auth::login, onRegister = { nav.navigate(Register) })
        }
        composable<Register> {
            RegisterScreen(onRegister = container.auth::register, onLogin = { nav.popBackStack() })
        }
    }
}
