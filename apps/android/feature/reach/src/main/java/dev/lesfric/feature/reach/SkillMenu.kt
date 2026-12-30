package dev.lesfric.feature.reach

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import androidx.compose.ui.Modifier
import androidx.compose.foundation.layout.fillMaxWidth

/** What can be done with one skill, or with each of several that meet the same ask. */
@Composable
internal fun SkillSheet(
    reach: Reach,
    names: List<String>,
    all: Map<String, SkillState>,
    quote: String?,
    onJobs: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    val goal = rememberAction()
    var added by remember { mutableStateOf("") }
    Sheet(names.joinToString(" or "), onDismiss) {
        if (!quote.isNullOrEmpty()) Quiet("“$quote”")
        val wide = Modifier.fillMaxWidth()
        names.forEach { name ->
            val current = all.of(name)
            val mark = { level: String? ->
                reach.repo.markSoon(name, level)
                onDismiss()
            }
            Text("$name · ${current.label}", style = Type.name)
            if (current != SkillState.Resume && current != SkillState.Known) LButton("I know this", { mark("know") }, wide)
            if (current != SkillState.Resume && current != SkillState.Learning) LButton("I’m learning this", { mark("learning") }, wide)
            if (current == SkillState.Known || current == SkillState.Learning) LButton("Remove mark", { mark(null) }, wide)
            LButton(if (added == name) "Goal added" else "Add as a goal", {
                if (added != name) goal.run {
                    reach.addGoal("Learn $name")
                    added = name
                }
            }, wide)
            LButton("Other jobs asking for it", {
                onDismiss()
                onJobs(name)
            }, wide, variant = Variant.Ghost)
        }
        ErrorNote(goal.error)
    }
}
