package dev.lesfric.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf

/** Who a time entry was spent with, and how. */
data class PeopleLink(
    val personIds: List<String> = emptyList(),
    val medium: String? = null,
    val topic: String? = null,
    val reason: String? = null,
    val initiatedBy: String? = null,
)

/**
 * The bits of Connect's UI that other features show. Connect implements this and the app
 * provides it, so the features don't depend on each other.
 */
interface PeopleSlots {
    @Composable
    fun Picker(label: String, value: List<String>, onChange: (List<String>) -> Unit)

    /** The people on a time entry, plus the interaction details once someone is chosen. */
    @Composable
    fun EntryFields(value: PeopleLink, onChange: (PeopleLink) -> Unit)

    /** A button that records a standalone interaction on the given local date. */
    @Composable
    fun TrackerAction(date: String)
}

val LocalPeopleSlots = staticCompositionLocalOf<PeopleSlots?> { null }
