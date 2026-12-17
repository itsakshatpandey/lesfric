package dev.lesfric.app

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import dev.lesfric.feature.identity.data.User

@Composable
fun SignedIn(container: AppContainer, user: User) {
    Text("Signed in as ${user.displayName}")
}
