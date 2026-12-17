package dev.lesfric.feature.reflect.commit.ui

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import dev.lesfric.core.network.Dates
import dev.lesfric.feature.reflect.commit.data.CommitRepository
import kotlinx.serialization.Serializable

@Serializable internal data object GoalsRoute
@Serializable internal data class TreeRoute(val id: String)
@Serializable internal data class GoalRoute(val id: String)

/** The Commit screens: goals → a goal's tree → a goal from that tree. */
@Composable
fun CommitScreens(repo: CommitRepository, timezone: String, onSignOut: () -> Unit) {
    val nav = rememberNavController()
    val today = remember(timezone) { Dates.today(timezone) }
    NavHost(nav, startDestination = GoalsRoute) {
        composable<GoalsRoute> {
            GoalsScreen(repo, today, onOpen = { nav.navigate(TreeRoute(it)) }, onSignOut = onSignOut)
        }
        composable<TreeRoute> {
            TreeScreen(repo, it.toRoute<TreeRoute>().id, onBack = { nav.popBackStack() }, onOpenGoal = { id -> nav.navigate(GoalRoute(id)) })
        }
        composable<GoalRoute> { Text("Goal ${it.toRoute<GoalRoute>().id}") }
    }
}
