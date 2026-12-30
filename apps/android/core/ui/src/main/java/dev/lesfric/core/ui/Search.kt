package dev.lesfric.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/** Whether every word of the query is somewhere in the given text. An empty query matches. */
fun matches(query: String, vararg texts: String?): Boolean {
    val text = texts.filterNotNull().joinToString(" ")
    return query.split(' ').all { text.contains(it, ignoreCase = true) }
}

/** Like [Choice], for long lists: it opens in place with a box that narrows the options down. */
@Composable
fun SearchChoice(
    label: String,
    options: List<Pair<String, String>>,
    selected: String,
    /** When given, a last row makes a new one; it is handed what was typed in the box. */
    createLabel: String? = null,
    onCreate: (String) -> Unit = {},
    onSelect: (String) -> Unit,
) {
    var open by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Label(label)
        Row(
            Modifier.fillMaxWidth().heightIn(min = 48.dp).background(Tokens.surface, FieldShape).border(1.dp, Tokens.lineStrong, FieldShape)
                .clickable {
                    open = !open
                    query = ""
                }.padding(horizontal = 14.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(options.firstOrNull { it.first == selected }?.second.orEmpty(), style = Type.body, modifier = Modifier.weight(1f))
            Icon(Icons.Rounded.KeyboardArrowDown, null, tint = Tokens.text2)
        }
        if (open) {
            LTextField("Search", query, { query = it })
            val shown = options.filter { matches(query, it.second) }
            Column(Modifier.fillMaxWidth().heightIn(max = 240.dp).background(Tokens.surface, FieldShape).border(1.dp, Tokens.line, FieldShape).verticalScroll(rememberScrollState())) {
                if (shown.isEmpty()) Text("Nothing matches", style = Type.bodySmall, modifier = Modifier.padding(14.dp))
                if (createLabel != null) {
                    val typed = query.trim()
                    Text(
                        "+  $createLabel" + if (typed.isEmpty()) "…" else " “$typed”",
                        style = Type.body.copy(fontWeight = Type.strong),
                        modifier = Modifier.fillMaxWidth().clickable {
                            open = false
                            onCreate(typed)
                        }.padding(horizontal = 14.dp, vertical = 12.dp),
                    )
                }
                shown.forEach { (value, text) ->
                    Text(
                        text, style = Type.body,
                        modifier = Modifier.fillMaxWidth().clickable {
                            open = false
                            onSelect(value)
                        }.padding(horizontal = 14.dp, vertical = 12.dp),
                    )
                }
            }
        }
    }
}
