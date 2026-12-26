package dev.lesfric.feature.reflect.album

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.util.LruCache
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.nio.ByteBuffer
import kotlin.math.max

/** What the server accepts as it is. */
private val ACCEPTED = setOf("image/png", "image/jpeg", "image/webp", "image/gif")

/** A picture from the camera or the gallery, ready to send: untouched where the server takes its format. */
internal fun readForUpload(context: Context, uri: Uri): Pair<ByteArray, String> {
    val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
        ?: throw IOException("That picture can't be opened")
    val type = context.contentResolver.getType(uri) ?: "image/jpeg"
    if (type in ACCEPTED && bytes.size <= AlbumRepository.MAX_BYTES) return bytes to type
    // HEIC and the like, or something huge.
    val bitmap = decode(bytes, 4096) ?: throw IOException("That file isn't a picture this app can read")
    val out = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)
    return out.toByteArray() to "image/jpeg"
}

/** Decodes no larger than about [side] pixels on the long edge, the right way up where Android can tell. */
internal fun decode(bytes: ByteArray, side: Int): Bitmap? = try {
    if (Build.VERSION.SDK_INT >= 28) {
        ImageDecoder.decodeBitmap(ImageDecoder.createSource(ByteBuffer.wrap(bytes))) { decoder, info, _ ->
            val longest = max(info.size.width, info.size.height)
            if (longest > side) decoder.setTargetSize(info.size.width * side / longest, info.size.height * side / longest)
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        }
    } else {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        var sample = 1
        while (max(bounds.outWidth, bounds.outHeight) / sample > side) sample *= 2
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
    }
} catch (e: IOException) {
    null
}

/** Thumbnails kept while the app runs, so scrolling back doesn't fetch them again. */
internal object Thumbnails : LruCache<String, Bitmap>(24 * 1024 * 1024) {
    override fun sizeOf(key: String, value: Bitmap) = value.byteCount
}
