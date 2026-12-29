package dev.lesfric.app

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Place
import dev.lesfric.core.ui.SceneTitle
import dev.lesfric.core.ui.StatPanels
import dev.lesfric.core.ui.Tabs
import dev.lesfric.core.ui.Type

/** Which part of the server's patterns each topic shows. */
private val topics = mapOf(
    "overview" to "reflect", "time" to "chronicle", "focus" to "focus", "feelings" to "capture",
    "people" to "connect", "ranking" to "ranking", "goals" to "commit", "notes" to "record",
)

/** Every pattern found across the app, one topic at a time. */
@Composable
internal fun StatsScreen(onPerson: (String) -> Unit) {
    var topic by rememberSaveable { mutableStateOf("overview") }
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState())
            .padding(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 40.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SceneTitle(Place.Stars, "Stats", "What it all adds up to")
        Tabs(topics.keys.toList(), topic, { topic = it })
        if (topic == "ranking") Text(
            "Who moves your mood. Each day you saw someone, the feeling closest after is compared with your average over the week before. Days with several people are shared out by time together, and with only a few days the number stays near zero. Zero is an ordinary day with people, and each name says how sure it is.",
            style = Type.bodySmall,
        )
        StatPanels(topics.getValue(topic), full = topic == "ranking", onPerson = onPerson)
    }
}
