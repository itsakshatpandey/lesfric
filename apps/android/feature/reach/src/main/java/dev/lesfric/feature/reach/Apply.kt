package dev.lesfric.feature.reach

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import dev.lesfric.core.network.json
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LesfricTheme
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import java.util.Base64
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import kotlinx.serialization.builtins.ListSerializer

/** What fill.js needs for one application, as the web page hands it to the extension. No login. */
internal fun pack(job: Job, profile: Profile, pdf: Pdf?): JsonObject {
    val content = job.resume?.content
    val answers = job.resume?.answers.orEmpty() + profile.answers.map { Answer(question = it.question, answer = it.answer) }
    return buildJsonObject {
        put("contact", json.encodeToJsonElement(Contact.serializer(), content?.contact ?: profile.contact))
        put("education", json.encodeToJsonElement(ListSerializer(Education.serializer()), content?.education ?: profile.education))
        putJsonArray("answers") {
            answers.filter { !it.answer.isNullOrEmpty() }.forEach { a ->
                addJsonObject {
                    put("field", a.field)
                    put("question", a.question)
                    put("answer", a.answer)
                }
            }
        }
        if (pdf == null) {
            put("pdf", JsonNull)
        } else {
            putJsonObject("pdf") {
                put("name", pdf.name)
                put("base64", Base64.getEncoder().encodeToString(pdf.bytes))
            }
        }
    }
}

/** The application being filled. Kept in memory only, never in an intent or on disk. */
private object Handoff {
    var title = ""
    var url = ""
    var pack: JsonObject? = null
}

internal fun openApplication(context: Context, job: Job, profile: Profile, pdf: Pdf?) {
    // Links come from job feeds, so only web addresses are opened.
    if (Uri.parse(job.applyUrl).scheme !in listOf("https", "http")) return toast(context, "That isn't a web link")
    Handoff.title = "${job.title} · ${job.companyName}"
    Handoff.url = job.applyUrl
    Handoff.pack = pack(job, profile, pdf)
    context.startActivity(Intent(context, ApplyActivity::class.java))
}

/**
 * The application form in the app's own browser. Fill runs the extension's fill.js, which never
 * submits, ticks a box or overwrites. The user reads the form and sends it.
 */
class ApplyActivity : ComponentActivity() {
    private var web: WebView? = null
    private var chosen: ValueCallback<Array<Uri>>? = null

    // The form's own upload button. The callback has to be answered, even with nothing.
    private val picker = registerForActivityResult(StartActivityForResult()) {
        chosen?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(it.resultCode, it.data))
        chosen = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
        )
        val pack = Handoff.pack
        // Gone when the system has ended the app in the meantime.
        if (pack == null) return finish()
        val view = browser()
        web = view
        view.loadUrl(Handoff.url)
        setContent { LesfricTheme { Screen(view, Handoff.title, pack) } }
    }

    override fun onDestroy() {
        web?.destroy()
        web = null
        super.onDestroy()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun browser() = WebView(this).apply {
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.allowFileAccess = false
        webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val scheme = request.url.scheme
                if (scheme == "https" || scheme == "http") return false
                if (scheme == "mailto") openOutside(request.url)
                return true
            }
        }
        webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                chosen?.onReceiveValue(null)
                chosen = callback
                return try {
                    picker.launch(params.createIntent())
                    true
                } catch (_: Exception) {
                    chosen = null
                    false
                }
            }
        }
    }

    private fun openOutside(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: Exception) {
            toast(this, "No app can open that link")
        }
    }

    @Composable
    private fun Screen(view: WebView, title: String, pack: JsonObject) {
        val scope = rememberCoroutineScope()
        var note by androidx.compose.runtime.remember { mutableStateOf("Wait for the form to load, then press Fill.") }
        var busy by androidx.compose.runtime.remember { mutableStateOf(false) }
        var leaving by androidx.compose.runtime.remember { mutableStateOf(false) }
        BackHandler {
            when {
                view.canGoBack() -> view.goBack()
                // A second press, so that a filled form isn't lost to one stray swipe.
                leaving -> finish()
                else -> {
                    leaving = true
                    note = "Press back again to close this form."
                }
            }
        }
        Column(Modifier.fillMaxSize().background(Tokens.bg).safeDrawingPadding()) {
            Column(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(title, style = Type.name, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(note, style = Type.bodySmall)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    LButton(if (busy) "Filling…" else "Fill", {
                        busy = true
                        leaving = false
                        scope.launch {
                            note = fill(view, pack)
                            busy = false
                        }
                    }, Modifier.weight(1f), variant = Variant.Primary, enabled = !busy)
                    LButton("Close", ::finish, Modifier.weight(1f))
                }
            }
            AndroidView(factory = { view }, modifier = Modifier.weight(1f).fillMaxWidth())
        }
    }

    /** Runs fill.js on the page that is showing, and says what it did. */
    private suspend fun fill(view: WebView, pack: JsonObject): String {
        if (Uri.parse(view.url.orEmpty()).scheme != "https") return "This page isn't secure, so nothing was filled."
        val script = assets.open("fill.js").bufferedReader().use { it.readText() }
        // The pack is an argument, not a global, so the page's own scripts can't read it from there.
        view.evaluateJavascript("window.lesfricResult = null;\n(function (lesfricPack) {\n$script\n})($pack);", null)
        repeat(120) {
            delay(250)
            var reply: String? = null
            view.evaluateJavascript("window.lesfricResult") { reply = it }
            delay(50)
            val found = reply?.let { runCatching { json.parseToJsonElement(it) as? JsonObject }.getOrNull() }
            if (found != null) {
                if ("error" in found) return "Couldn't fill this form. Fill it by hand."
                val filled = found.getValue("filled").jsonPrimitive.int
                val need = found.getValue("need").jsonPrimitive.int
                return if (filled == 0 && need == 0) {
                    "Found nothing to fill. Open the form itself, or fill it by hand."
                } else {
                    "Filled $filled, $need still need you. Read every field, then submit."
                }
            }
        }
        return "Filling is taking too long. Check the form."
    }
}
