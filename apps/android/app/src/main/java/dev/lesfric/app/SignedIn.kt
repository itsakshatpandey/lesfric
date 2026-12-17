package dev.lesfric.app

import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import dev.lesfric.feature.identity.data.User
import dev.lesfric.feature.reflect.commit.ui.CommitScreens
import kotlinx.coroutines.launch

@Composable
fun SignedIn(container: AppContainer, user: User) {
    val scope = rememberCoroutineScope()
    CommitScreens(container.commit, user.timezone, onSignOut = { scope.launch { container.auth.logout() } })
}
