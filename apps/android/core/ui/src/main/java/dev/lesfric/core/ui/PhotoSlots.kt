package dev.lesfric.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf

/**
 * The pictures of a day or of something in Reflect. The album feature implements this and the
 * app provides it, so the other features don't depend on it.
 */
interface PhotoSlots {
    /** [kind] is "day", "person", "interaction", "goal" or "event"; a day's [targetId] is its date. */
    @Composable
    fun Photos(kind: String, targetId: String)

    /** Somewhere to pick pictures for something that isn't saved yet. */
    @Composable
    fun rememberDraft(): PhotoDraft
}

/** Pictures picked but not sent, because what they belong to has no id yet. */
interface PhotoDraft {
    val isEmpty: Boolean

    @Composable
    fun Card()

    /** Sends them. Those that went are taken out, so trying again sends only the rest. */
    suspend fun upload(kind: String, targetId: String)
}

val LocalPhotoSlots = staticCompositionLocalOf<PhotoSlots?> { null }
