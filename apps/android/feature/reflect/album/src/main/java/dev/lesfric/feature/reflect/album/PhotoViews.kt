package dev.lesfric.feature.reflect.album

import java.time.LocalDate
import dev.lesfric.core.ui.DateField
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.pager.HorizontalPager
import android.content.ActivityNotFoundException
import android.content.Context
import androidx.compose.runtime.MutableState
import dev.lesfric.core.ui.PhotoDraft
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.FileProvider
import dev.lesfric.core.network.displayMessage
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.PhotoSlots
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import dev.lesfric.core.ui.card
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

fun photoSlots(repo: AlbumRepository): PhotoSlots = object : PhotoSlots {
    @Composable
    override fun Photos(kind: String, targetId: String) = PhotoCard(repo, kind, targetId)

    @Composable
    override fun rememberDraft(): PhotoDraft {
        val context = LocalContext.current.applicationContext
        // Survives the app being put aside while the camera is open.
        val picked = rememberSaveable { mutableStateOf(listOf<String>()) }
        return remember { Draft(repo, context, picked) }
    }
}

private class Draft(private val repo: AlbumRepository, private val context: Context, picked: MutableState<List<String>>) : PhotoDraft {
    private var uris by picked
    override val isEmpty get() = uris.isEmpty()

    @Composable
    override fun Card() {
        var error by remember { mutableStateOf<String?>(null) }
        Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Pictures", style = Type.heading)
            PickButtons(true, { error = it }) { added -> uris = uris + added.map(Uri::toString) }
            ErrorNote(error)
            if (uris.isNotEmpty()) Text("Added when you save. Tap one to take it out.", style = Type.bodySmall)
            uris.chunked(3).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    row.forEach { uri ->
                        Box(
                            Modifier.weight(1f).aspectRatio(1f).clip(RoundedCornerShape(16.dp)).background(Tokens.raised)
                                .clickable { uris = uris - uri }.semantics { contentDescription = "Remove picture" },
                        ) { Preview(uri) }
                    }
                    repeat(3 - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }

    @Composable
    private fun Preview(uri: String) {
        val bitmap by produceState(Thumbnails.get(uri), uri) {
            if (value == null) {
                value = withContext(Dispatchers.IO) {
                    try {
                        decode(readForUpload(context, Uri.parse(uri)).first, 360)
                    } catch (e: Exception) {
                        null // The tile stays blank; saving says what is wrong with it.
                    }
                }?.also { Thumbnails.put(uri, it) }
            }
        }
        bitmap?.let { Image(it.asImageBitmap(), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) }
    }

    override suspend fun upload(kind: String, targetId: String) {
        // One at a time, so they keep the order they were picked in.
        for (uri in uris) {
            val (bytes, type) = withContext(Dispatchers.IO) { readForUpload(context, Uri.parse(uri)) }
            repo.add(kind, targetId, null, bytes, type)
            uris = uris - uri
        }
    }
}

/** The camera and the gallery, side by side. */
@Composable
private fun PickButtons(enabled: Boolean, onError: (String) -> Unit, onPicked: (List<Uri>) -> Unit) {
    val context = LocalContext.current
    // Survives the app being put aside while the camera is open.
    var taking by rememberSaveable { mutableStateOf<String?>(null) }
    val gallery = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia()) { if (it.isNotEmpty()) onPicked(it) }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { taken ->
        val file = taking?.let(::File)
        taking = null
        if (taken && file != null) onPicked(listOf(Uri.fromFile(file)))
    }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        LButton("Camera", {
            val file = File(context.cacheDir, "camera").apply { mkdirs() }.resolve("${System.currentTimeMillis()}.jpg")
            taking = file.absolutePath
            try {
                camera.launch(FileProvider.getUriForFile(context, "${context.packageName}.photos", file))
            } catch (e: ActivityNotFoundException) {
                onError("There's no camera app on this phone")
            }
        }, Modifier.weight(1f), enabled = enabled)
        LButton("Gallery", {
            gallery.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
        }, Modifier.weight(1f), enabled = enabled)
    }
}

@Composable
private fun PhotoCard(repo: AlbumRepository, kind: String, targetId: String) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val revision by repo.revision.collectAsState()
    var photos by remember(kind, targetId) { mutableStateOf<List<Photo>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var open by remember { mutableStateOf<Int?>(null) }
    // A person and a goal have no date of their own, so it is asked for.
    val dated = kind == "person" || kind == "goal"
    var date by rememberSaveable { mutableStateOf(LocalDate.now().toString()) }

    suspend fun attempt(block: suspend () -> Unit) {
        try {
            block()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            error = e.displayMessage()
        }
    }

    androidx.compose.runtime.LaunchedEffect(kind, targetId, revision) {
        attempt { photos = if (kind == "day") repo.day(targetId) else repo.photos(kind, targetId) }
    }

    fun add(uris: List<Uri>) {
        if (uris.isEmpty()) return
        error = null
        busy = true
        scope.launch {
            // One at a time, so they keep the order they were picked in.
            attempt {
                uris.forEach { uri ->
                    val (bytes, type) = withContext(Dispatchers.IO) { readForUpload(context, uri) }
                    repo.add(kind, targetId, date.takeIf { dated }, bytes, type)
                }
            }
            busy = false
        }
    }

    Column(Modifier.fillMaxWidth().card().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(if (busy) "Pictures · adding…" else "Pictures", style = Type.heading)
        if (dated) DateField("Date of the pictures you add", date) { date = it ?: LocalDate.now().toString() }
        PickButtons(!busy, { error = it }, ::add)
        ErrorNote(error)
        if (photos?.isEmpty() == true) Text("No pictures yet.", style = Type.bodySmall)
        photos.orEmpty().withIndex().chunked(3).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { (index, photo) ->
                    Box(
                        Modifier.weight(1f).aspectRatio(1f).clip(RoundedCornerShape(16.dp)).background(Tokens.raised)
                            .clickable { open = index }.semantics { contentDescription = "Open picture" },
                    ) { Picture(repo, photo, 360, ContentScale.Crop, Modifier.fillMaxSize()) }
                }
                repeat(3 - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }

    val all = photos.orEmpty()
    val start = open
    if (start != null && all.isNotEmpty()) {
        Viewer(repo, all, start.coerceAtMost(all.lastIndex), { open = null }) { photo ->
            // The next one slides into its place.
            if (all.size == 1) open = null
            photos = all - photo
            scope.launch { attempt { repo.delete(photo.id) } }
        }
    }
}

private val sources = mapOf(
    "day" to "Added to the day",
    "person" to "From a person",
    "interaction" to "From an interaction",
    "goal" to "From a goal",
    "event" to "From an event",
)

/** One picture at a time, full screen. Swipe sideways for the others. */
@Composable
private fun Viewer(repo: AlbumRepository, photos: List<Photo>, start: Int, onClose: () -> Unit, onDelete: (Photo) -> Unit) {
    val pager = rememberPagerState(start) { photos.size }
    Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false)) {
        val current = photos.getOrNull(pager.currentPage)
        var confirming by remember(current?.id) { mutableStateOf(false) }
        Column(Modifier.fillMaxSize().background(Color.Black).safeDrawingPadding().padding(12.dp)) {
            HorizontalPager(pager, Modifier.weight(1f).fillMaxWidth(), pageSpacing = 16.dp, key = { photos[it].id }) { page ->
                Picture(repo, photos[page], 2048, ContentScale.Fit, Modifier.fillMaxSize())
            }
            if (current != null) Text(
                "${pager.currentPage + 1} of ${photos.size} · ${sources[current.kind].orEmpty()}",
                style = Type.label.copy(color = Color.White.copy(alpha = 0.7f)),
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth().padding(vertical = 10.dp),
            )
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                LButton(if (confirming) "Tap again to delete" else "Delete", {
                    if (!confirming) confirming = true
                    else current?.let(onDelete)
                }, Modifier.weight(1f), variant = if (confirming) Variant.Danger else Variant.Default)
                LButton("Close", onClose, Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun Picture(repo: AlbumRepository, photo: Photo, side: Int, scale: ContentScale, modifier: Modifier) {
    val key = "${photo.id}@$side"
    val bitmap by produceState(Thumbnails.get(key), key) {
        if (value == null) {
            value = try {
                val bytes = repo.bytes(photo.id)
                withContext(Dispatchers.Default) { decode(bytes, side) }?.also { Thumbnails.put(key, it) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                null // The tile stays blank; reopening the screen tries again.
            }
        }
    }
    bitmap?.let { Image(it.asImageBitmap(), null, modifier, contentScale = scale) }
}
