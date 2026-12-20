package dev.lesfric.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf

/** A thought, feeling or event form to open: a new one, or the one with [id]. */
data class CaptureRequest(
    val kind: String,
    val id: String? = null,
    /** The local date a new record starts out on. Null means today. */
    val date: String? = null,
    val moment: String = "day",
)

/** The bits of Capture's UI that other features show. Capture implements this, the app provides it. */
interface CaptureSlots {
    @Composable
    fun Form(request: CaptureRequest, onDismiss: () -> Unit)

    /**
     * The thoughts and feelings about one event or interaction, for showing under it in a list,
     * with buttons to add more. [personIds] is who a new one starts out being about.
     */
    @Composable
    fun Linked(eventId: String?, interactionId: String?, personIds: List<String>)

    /** Bumped whenever something is written, so screens showing Capture's records can reload. */
    @Composable
    fun revision(): Int
}

val LocalCaptureSlots = staticCompositionLocalOf<CaptureSlots?> { null }
