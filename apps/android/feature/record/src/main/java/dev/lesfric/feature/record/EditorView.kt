package dev.lesfric.feature.record

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.util.Base64
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.RenderProcessGoneDetail
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import dev.lesfric.core.network.json
import dev.lesfric.core.ui.Tokens
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import kotlin.coroutines.resume
import kotlin.coroutines.suspendCoroutine

private fun quoted(value: String) = JsonPrimitive(value).toString()

/** Lets the screen ask the page for its latest content. */
internal class EditorHandle {
    var view: WebView? = null

    /** The blocks as the editor has them right now, including the last keystrokes. */
    suspend fun document(): String? {
        val web = view ?: return null
        return suspendCoroutine { done ->
            web.evaluateJavascript("window.lesfric ? window.lesfric.document() : null") { result ->
                done.resume(if (result == null || result == "null") null else json.decodeFromString<String>(result))
            }
        }
    }
}

/**
 * The web app's block editor, packed into the APK. The page can reach nothing but this bridge:
 * it loads no address, and pictures go through the app, which holds the sign-in.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
internal fun BlockEditor(
    repo: RecordRepository,
    /** The note that pictures are uploaded to; null where there is nowhere to put them. */
    noteId: String?,
    /** "load" for a note's blocks, "loadMarkdown" for a text kept as markdown. */
    load: String,
    content: String,
    handle: EditorHandle,
    background: Color,
    onChange: (String) -> Unit,
    onError: (String) -> Unit,
    modifier: Modifier = Modifier,
    onSize: (Int) -> Unit = {},
    onCaret: (top: Float, bottom: Float) -> Unit = { _, _ -> },
) {
    val context = LocalContext.current
    val dark = Tokens.dark
    val fill = background.toArgb()
    val chooser = remember { arrayOfNulls<ValueCallback<Array<Uri>>>(1) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        chooser[0]?.onReceiveValue(if (uri == null) emptyArray() else arrayOf(uri))
        chooser[0] = null
    }
    AndroidView(
        modifier = modifier,
        // Each editor destroys its own page. When the layout changes, the new editor is made before
        // the old one is let go, so the handle may already point at the new page.
        onRelease = { web ->
            if (handle.view === web) handle.view = null
            web.destroy()
        },
        factory = {
            val web = WebView(context)
            // Without its own size a WebView takes "as tall as my content", and then lays the page
            // out in a window of no height.
            web.layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            web.settings.javaScriptEnabled = true
            // Toggle blocks keep whether they are open in localStorage, which is null without this.
            web.settings.domStorageEnabled = true
            // Only the app's own assets; no other file on the phone.
            web.settings.allowFileAccess = false
            web.settings.allowContentAccess = false
            web.setBackgroundColor(fill)

            fun run(script: String) = web.post { if (handle.view === web) web.evaluateJavascript(script, null) }
            fun answer(request: Int, value: String?) =
                run("window.lesfric.answer($request, ${if (value == null) "null" else quoted(value)})")

            fun transfer(request: Int, what: String, block: suspend () -> String) {
                repo.scope.launch {
                    try {
                        answer(request, block())
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        onError("$what: ${e.message}")
                        answer(request, null)
                    }
                }
            }

            web.addJavascriptInterface(object {
                @JavascriptInterface
                fun ready() {
                    run("window.lesfric.$load(${quoted(content)}, $dark)")
                }

                @JavascriptInterface
                fun changed(value: String) {
                    web.post { onChange(value) }
                }

                @JavascriptInterface
                fun size(height: Int) {
                    web.post { onSize(height) }
                }

                @JavascriptInterface
                fun caret(top: Float, bottom: Float) {
                    web.post { if (web.hasFocus()) onCaret(top, bottom) }
                }

                @JavascriptInterface
                fun upload(request: Int, dataUrl: String) = transfer(request, "Couldn't add the picture") {
                    val type = dataUrl.substringAfter("data:").substringBefore(';')
                    val bytes = Base64.decode(dataUrl.substringAfter(','), Base64.DEFAULT)
                    repo.addImage(noteId ?: error("Pictures go in the Pictures box"), bytes, type)
                }

                @JavascriptInterface
                fun image(request: Int, assetId: String) = transfer(request, "Couldn't load a picture") {
                    val (bytes, type) = repo.image(assetId)
                    "data:$type;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)
                }
            }, "Android")

            web.webViewClient = object : WebViewClient() {
                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    onError("The editor stopped. Open the note again.")
                    return true
                }

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    // A link in a note opens in the browser, never inside the editor.
                    val url = request.url
                    if (url.scheme == "http" || url.scheme == "https") {
                        context.startActivity(Intent(Intent.ACTION_VIEW, url))
                    }
                    return true
                }
            }
            web.webChromeClient = object : WebChromeClient() {
                // A page that fails is otherwise just blank: say why.
                override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                    if (message.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                        onError("Editor: ${message.message().take(300)}")
                    }
                    return false
                }

                override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                    chooser[0]?.onReceiveValue(emptyArray())
                    chooser[0] = callback
                    pick.launch("image/*")
                    return true
                }
            }
            handle.view = web
            web.loadUrl("file:///android_asset/editor.html")
            web
        },
    )
}
