package dev.lesfric.feature.reflect.commit.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.lesfric.core.network.Dates
import dev.lesfric.core.ui.StatusLabel
import dev.lesfric.core.ui.Tokens
import dev.lesfric.core.ui.Type
import dev.lesfric.feature.reflect.commit.data.CommitRepository
import dev.lesfric.feature.reflect.commit.domain.Task
import dev.lesfric.feature.reflect.commit.domain.plural
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** Everything about a task apart from its name, with what can be done to it. For other screens. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TaskDetails(repo: CommitRepository, taskId: String, today: String, taskAction: @Composable (Task) -> Unit) {
    val task = load(repo, "all-tasks") { repo.allTasks(open = null) }.data?.firstOrNull { it.id == taskId } ?: return
    var more by remember(taskId) { mutableStateOf(false) }
    var editing by remember(taskId) { mutableStateOf(false) }
    var error by remember(taskId) { mutableStateOf<Throwable?>(null) }
    val scope = rememberCoroutineScope()
    val finished = task.status == "completed" || task.status == "cancelled"
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        task.description?.let {
            Text(
                it, style = Type.bodySmall, maxLines = if (more) Int.MAX_VALUE else 2, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.fillMaxWidth().clickable { more = !more },
            )
        }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            FlowRow(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                StatusLabel(task.status)
                if (task.goalName.isNotEmpty()) Text(task.goalName, style = Type.label)
                if (task.kind == "recurring") {
                    Text("${task.describeRecurrence()} · done ${plural(task.completionCount, "time")}", style = Type.label)
                }
                task.effectiveDeadline?.let {
                    val due = if (finished) Dates.short(it, today) else "${Dates.short(it, today)} · ${Dates.dueIn(it, today)}"
                    Text(due, style = Type.label.copy(color = if (task.isOverdue) Tokens.danger else Tokens.text2))
                }
            }
            if (!finished) taskAction(task)
            OverflowMenu(
                "Actions for ${task.name}",
                statusMoves(task.kind, task.status).map { (to, label) ->
                    Action(label) {
                        scope.launch {
                            try {
                                error = null
                                repo.updateTask(task.id, buildJsonObject { put("status", to) })
                            } catch (e: CancellationException) {
                                throw e
                            } catch (e: Exception) {
                                error = e
                            }
                        }
                    }
                } + Action("Edit task") { editing = true },
            )
        }
        WriteError(error)
    }
    if (editing) TaskFormSheet(repo, task.goalId, task, false) { editing = false }
}
