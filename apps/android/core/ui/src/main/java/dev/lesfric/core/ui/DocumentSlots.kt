package dev.lesfric.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf

/**
 * The block editor for a text kept as markdown, written in place in a page. The record feature
 * implements this and the app provides it, so the other features don't depend on it.
 */
interface DocumentSlots {
    /** Saves as you type. [key] says which text this is, so that unsaved work finds its way back. */
    @Composable
    fun Editor(key: String, value: String, onSave: suspend (String) -> Unit)
}

val LocalDocumentSlots = staticCompositionLocalOf<DocumentSlots?> { null }
