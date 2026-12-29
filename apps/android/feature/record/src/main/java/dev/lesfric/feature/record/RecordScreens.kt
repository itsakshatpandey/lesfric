package dev.lesfric.feature.record

import androidx.activity.compose.BackHandler
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue

/** Study notes: the tree, one note, and turning a chat into notes. */
@Composable
fun RecordScreens(repo: RecordRepository) {
    // "", "note/<id>", "new/<target id or nothing>", "job/<id>", "revise" or "read/<id>".
    var route by rememberSaveable { mutableStateOf("") }
    val kind = route.substringBefore('/')
    val id = route.substringAfter('/', "")
    val list = { route = "" }
    val wanted by repo.openRequest.collectAsState()
    androidx.compose.runtime.LaunchedEffect(wanted) {
        wanted?.let {
            route = if (it == REVISE) REVISE else "note/$it"
            repo.requestOpen(null)
        }
    }

    // The note screen handles Back itself, so that it saves on the way out.
    BackHandler(enabled = route != "" && kind != "note", onBack = list)
    when (kind) {
        "note" -> NoteScreen(repo, id, onBack = list, onOpen = { route = "note/$it" }, onBuild = { route = "new/$it" }, go = { route = it })
        "new" -> NewFromChatScreen(repo, id.ifEmpty { null }, onBack = list, onMade = { route = "job/$it" })
        "job" -> JobScreen(repo, id, onBack = list, onApplied = { route = if (it == null) "" else "note/$it" })
        REVISE -> ReviseScreen(repo, onBack = list, onOpen = { route = "note/$it" })
        "read" -> ReadScreen(repo, id, onBack = list, onOpen = { route = "note/$it" })
        else -> LibraryScreen(repo, open = { route = it })
    }
}
