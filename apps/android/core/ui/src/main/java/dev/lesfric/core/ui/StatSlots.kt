package dev.lesfric.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf

/**
 * The patterns worked out on the server, drawn wherever a screen asks for them. The app provides
 * this. [target] is a section such as "connect", or "person/<id>". [full] shows every row.
 */
fun interface StatSlots {
    @Composable
    fun Panels(target: String, full: Boolean, onPerson: ((String) -> Unit)?)
}

val LocalStatSlots = staticCompositionLocalOf<StatSlots?> { null }

@Composable
fun StatPanels(target: String, full: Boolean = false, onPerson: ((String) -> Unit)? = null) {
    LocalStatSlots.current?.Panels(target, full, onPerson)
}
