package dev.lesfric.feature.reflect.commit.ui

import androidx.compose.runtime.compositionLocalOf
import dev.lesfric.feature.reflect.commit.data.NoTimeStats
import dev.lesfric.feature.reflect.commit.data.TimeStatsSource
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import dev.lesfric.feature.reflect.commit.domain.Task
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import dev.lesfric.core.network.Dates
import dev.lesfric.feature.reflect.commit.data.CommitRepository
import kotlinx.serialization.Serializable

/** A Chronicle category, as much of it as Commit needs to show. */
data class CategoryOption(val id: String, val name: String, val archived: Boolean)

internal class Slots(
    val categories: (suspend () -> List<CategoryOption>)?,
    val taskAction: @Composable (Task) -> Unit,
    val goalExtra: @Composable (String) -> Unit,
)

internal val LocalSlots = staticCompositionLocalOf { Slots(null, {}, {}) }

/** Minutes tracked on each task, by task id, for the task lists. */
internal val LocalTaskTotals = compositionLocalOf<Map<String, Int>> { emptyMap() }

@Serializable internal data object GoalsRoute
@Serializable internal data class TreeRoute(val id: String)
@Serializable internal data class GoalRoute(val id: String)

/** The Commit screens: goals → a goal's tree → a goal from that tree. */
@Composable
fun CommitScreens(
    repo: CommitRepository,
    timezone: String,
    timeStats: TimeStatsSource = NoTimeStats,
    categories: (suspend () -> List<CategoryOption>)? = null,
    taskAction: @Composable (Task) -> Unit = {},
    goalExtra: @Composable (String) -> Unit = {},
    /** Statistics across the goals, shown as a tab of their own. */
    stats: @Composable () -> Unit = {},
) = CompositionLocalProvider(LocalSlots provides Slots(categories, taskAction, goalExtra)) {
    val nav = rememberNavController()
    val today = remember(timezone) { Dates.today(timezone) }
    val totals = load(repo, "task-totals") { timeStats.taskTotals() }.data.orEmpty()
    CompositionLocalProvider(LocalTaskTotals provides totals) { NavHost(nav, startDestination = GoalsRoute) {
        composable<GoalsRoute> {
            GoalsScreen(repo, timeStats, today, stats, onOpen = { nav.navigate(TreeRoute(it)) })
        }
        composable<TreeRoute> {
            TreeScreen(repo, timeStats, it.toRoute<TreeRoute>().id, onBack = { nav.popBackStack() }, onOpenGoal = { id -> nav.navigate(GoalRoute(id)) })
        }
        composable<GoalRoute> {
            GoalScreen(
                repo, timeStats, it.toRoute<GoalRoute>().id, today,
                onBack = { nav.popBackStack() },
                onOpenGoal = { id -> nav.navigate(GoalRoute(id)) },
                onOpenTree = { id -> nav.navigate(TreeRoute(id)) },
            )
        }
    } }
}
