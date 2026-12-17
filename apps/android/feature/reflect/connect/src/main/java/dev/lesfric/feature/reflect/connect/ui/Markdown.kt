package dev.lesfric.feature.reflect.connect.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type

private val inline = Regex("""\*\*(.+?)\*\*|~~(.+?)~~|`([^`]+)`|\*([^*\s][^*]*)\*|\b_(.+?)_\b""")

private fun styled(text: String): AnnotatedString = buildAnnotatedString {
    var at = 0
    for (match in inline.findAll(text)) {
        append(text.substring(at, match.range.first))
        val (bold, struck, code, star, under) = match.destructured
        when {
            bold.isNotEmpty() -> withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(bold) }
            struck.isNotEmpty() -> withStyle(SpanStyle(textDecoration = TextDecoration.LineThrough)) { append(struck) }
            code.isNotEmpty() -> withStyle(SpanStyle(fontFamily = FontFamily.Monospace, background = Tokens.raised)) { append(code) }
            else -> withStyle(SpanStyle(fontStyle = FontStyle.Italic)) { append(star.ifEmpty { under }) }
        }
        at = match.range.last + 1
    }
    append(text.substring(at))
}

private val heading = Regex("""^(#{1,6})\s+(.*)$""")
private val task = Regex("""^(\s*)[-*+]\s+\[([ xX])]\s*(.*)$""")
private val bullet = Regex("""^(\s*)[-*+](?:\s+(.*))?$""")
private val numbered = Regex("""^(\s*)(\d+)[.)]\s+(.*)$""")

@Composable
private fun Item(marker: String, indent: String, text: String, style: TextStyle = Type.body) {
    Row(Modifier.padding(start = (indent.length * 8).dp)) {
        Text(marker, style = Type.body.copy(color = Tokens.text2), modifier = Modifier.width(26.dp))
        Text(styled(text), style = style)
    }
}

/** The everyday subset of markdown: headings, lists, checkboxes, bold, italics and code. */
@Composable
internal fun Markdown(source: String) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        source.lines().forEach { line ->
            if (line.isBlank()) return@forEach
            val h = heading.matchEntire(line)
            val t = task.matchEntire(line)
            val b = bullet.matchEntire(line)
            val n = numbered.matchEntire(line)
            when {
                h != null -> Text(
                    styled(h.groupValues[2]),
                    style = Type.heading.copy(fontSize = if (h.groupValues[1].length == 1) 21.sp else 17.sp, lineHeight = 26.sp),
                    modifier = Modifier.padding(top = 8.dp),
                )
                t != null -> {
                    val done = t.groupValues[2].isNotBlank()
                    Item(if (done) "☑" else "☐", t.groupValues[1], t.groupValues[3], if (done) Type.body.copy(color = Tokens.text2, textDecoration = TextDecoration.LineThrough) else Type.body)
                }
                b != null -> Item("•", b.groupValues[1], b.groupValues[2])
                n != null -> Item("${n.groupValues[2]}.", n.groupValues[1], n.groupValues[3])
                else -> Text(styled(line.removePrefix("> ")), style = Type.body)
            }
        }
    }
}
