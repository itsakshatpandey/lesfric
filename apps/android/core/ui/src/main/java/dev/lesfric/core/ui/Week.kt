package dev.lesfric.core.ui

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier

/**
 * The Monday of the one week a statistics screen is shown for, inside the week review. Null
 * everywhere else, where the screen offers its own choice of period.
 */
val LocalFixedWeek = compositionLocalOf<String?> { null }

/** A screen scrolls itself, except inside the week review, which already does. */
@Composable
fun Modifier.pageScroll(): Modifier =
    if (LocalFixedWeek.current != null) fillMaxWidth() else fillMaxSize().verticalScroll(rememberScrollState())

/** The drawings of one week, for screens that don't belong to Reflect. The app provides these. */
interface WeekGraphs {
    @Composable
    fun Feelings(week: String)

    @Composable
    fun People(week: String)
}

val LocalWeekGraphs = staticCompositionLocalOf<WeekGraphs?> { null }
