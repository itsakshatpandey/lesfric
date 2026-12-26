package dev.lesfric.feature.record

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lesfric.core.ui.Shape
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

private val JsonElement?.text get() = (this as? JsonPrimitive)?.contentOrNull
private val JsonElement?.items get() = (this as? JsonArray).orEmpty()
private val JsonElement?.fields get() = this as? JsonObject

private fun inline(content: JsonElement?): AnnotatedString = buildAnnotatedString {
    if (content is JsonPrimitive) append(content.contentOrNull.orEmpty())
    content.items.forEach { element ->
        val part = element.fields ?: return@forEach
        if (part["type"].text == "link") {
            append(inline(part["content"]))
            return@forEach
        }
        val styles = part["styles"].fields
        fun on(name: String) = styles?.get(name).text == "true"
        withStyle(
            SpanStyle(
                fontWeight = if (on("bold")) FontWeight.Bold else null,
                fontStyle = if (on("italic")) FontStyle.Italic else null,
                fontFamily = if (on("code")) FontFamily.Monospace else null,
            ),
        ) { append(part["text"].text.orEmpty()) }
    }
}

/** Blocks as plain reading matter, for looking over a change or an earlier version. */
@Composable
internal fun BlocksPreview(blocks: JsonArray, depth: Int = 0) {
    Column(Modifier.padding(start = (depth * 14).dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
        var number = 0
        blocks.forEach { element ->
            val block = element.fields ?: return@forEach
            val type = block["type"].text
            val props = block["props"].fields
            val content = block["content"]
            number = if (type == "numberedListItem") number + 1 else 0
            when (type) {
                "heading" -> Text(inline(content), style = Type.heading.copy(fontSize = if (props?.get("level").text == "1") 20.sp else 16.sp))
                "bulletListItem", "toggleListItem" -> Bulleted("•", inline(content))
                "numberedListItem" -> Bulleted("$number.", inline(content))
                "checkListItem" -> Bulleted(if (props?.get("checked").text == "true") "☑" else "☐", inline(content))
                "quote" -> Bulleted("│", inline(content))
                "codeBlock" -> Text(
                    inline(content),
                    style = Type.mono.copy(fontFamily = FontFamily.Monospace, color = Tokens.text),
                    modifier = Modifier.fillMaxWidth().background(Tokens.raised, Shape).padding(10.dp),
                )
                "table" -> content.fields?.get("rows").items.forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        row.fields?.get("cells").items.forEach { cell ->
                            Text(inline(cell.fields?.get("content") ?: cell), style = Type.bodySmall.copy(color = Tokens.text), modifier = Modifier.weight(1f))
                        }
                    }
                }
                "image" -> Text("[picture]", style = Type.bodySmall)
                else -> Text(inline(content), style = Type.body)
            }
            val children = block["children"].items
            if (children.isNotEmpty()) BlocksPreview(JsonArray(children), depth + 1)
        }
    }
}

@Composable
private fun Bulleted(mark: String, text: AnnotatedString) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(mark, style = Type.body.copy(color = Tokens.text2))
        Text(text, style = Type.body)
    }
}
