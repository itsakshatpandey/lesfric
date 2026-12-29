package dev.lesfric.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf

/** Who a time entry was spent with, and how. */
data class PeopleLink(
    val personIds: List<String> = emptyList(),
    val medium: String? = null,
    val topic: String? = null,
    val reason: String? = null,
    /** "me" and ids from [personIds]. */
    val initiatedBy: List<String> = emptyList(),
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

    /** Chooses which interactions a thought or feeling is about, narrowed to those with [personIds] if any. */
    @Composable
    fun InteractionPicker(
        personIds: List<String>,
        value: List<String>,
        /** [people] are those of an interaction just chosen, for the record to take on. */
        onChange: (ids: List<String>, people: List<String>) -> Unit,
    )

    /** The interactions of one local date, each with its feelings and thoughts. */
    @Composable
    fun DayInteractions(date: String)

    /** Who a record is about, as names, for reading. Nothing is shown for an empty list. */
    @Composable
    fun Names(label: String, personIds: List<String>)

    /** A button that records a standalone interaction on the given local date. [onDone] is called when its form closes. */
    @Composable
    fun TrackerAction(date: String, onDone: () -> Unit)
}

val LocalPeopleSlots = staticCompositionLocalOf<PeopleSlots?> { null }
