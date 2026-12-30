package dev.lesfric.feature.reach

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.lesfric.core.ui.Choice
import dev.lesfric.core.ui.ErrorNote
import dev.lesfric.core.ui.LButton
import dev.lesfric.core.ui.LTextField
import dev.lesfric.core.ui.Sheet
import dev.lesfric.core.ui.Tabs
import dev.lesfric.core.ui.Type
import dev.lesfric.core.ui.Variant
import kotlin.math.roundToInt
import kotlin.math.sqrt

/** One area of the tree, depth first: what builds on a skill sits under it, the most asked first. */
private fun branches(skills: List<Skill>, asked: (String) -> Int): List<Pair<Skill, Int>> {
    val names = skills.map { it.name }.toSet()
    val sorted = skills.sortedByDescending { asked(it.name) }
    val seen = HashSet<String>()
    fun walk(parent: String?, depth: Int): List<Pair<Skill, Int>> = sorted
        .filter { if (parent == null) it.after == null || it.after !in names else it.after == parent }
        .filter { seen.add(it.name) }
        .flatMap { listOf(it to depth) + walk(it.name, depth + 1) }
    return walk(null, 0)
}

@Composable
internal fun SkillsTab(reach: Reach, header: @Composable () -> Unit, onSkill: (String) -> Unit) {
    val revision by reach.repo.revision.collectAsState()
    val jobs = load(Unit, revision) { reach.repo.jobs() }
    val skills = load(Unit, revision) { reach.repo.skills() }
    var where by rememberSaveable { mutableStateOf("All") }
    var role by rememberSaveable { mutableStateOf("") }
    var more by rememberSaveable { mutableStateOf(false) }
    var editing by rememberSaveable { mutableStateOf(false) }
    var menu by remember { mutableStateOf<String?>(null) }
    val all = remember(skills.data) { states(skills.data) }
    val found = remember(jobs.data, all, where, role) {
        demand(jobs.data.orEmpty().filter { inWhere(it, where) && (role.isEmpty() || roleType(it.title) == role) }, all)
    }
    val list = skills.data?.skills.orEmpty()
    val known = list.map { it.name }.toSet()
    // Skills of the user's own, and those only a comparison found.
    val every = list + found.skills.keys.filter { it !in known }.map { Skill(it, "Other") }
    val visible = if (more) every else every.filter { it.name in found.skills || all.of(it.name) != SkillState.Missing }
    val most = found.skills.values.maxOfOrNull { it.asked } ?: 0
    val byName = list.associateBy { it.name }

    Page(header) {
        if (skills.data == null || jobs.data == null) {
            item {
                val error = skills.error ?: jobs.error
                if (error != null) ErrorNote(error) else Quiet("Loading…")
            }
            return@Page
        }
        item(key = "top") {
            androidx.compose.foundation.layout.Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Tabs(WHERE, where, { where = it })
                Choice("Role", listOf("" to "Any role") + ROLES.map { it to it }, role) { role = it }
                LButton("My skill set", { editing = true }, Modifier.fillMaxWidth())
                Quiet(
                    "From ${plural(found.total, "suitable job")} of the last 90 days." +
                        if (found.total < 20) " That is few, so this is a rough hint." else "",
                )
                val next = learnNext(found.skills)
                if (next.isNotEmpty()) Panel {
                    Heading("Learn next")
                    next.forEach { d ->
                        val after = byName[d.name]?.after
                        Row(
                            Modifier.fillMaxWidth().clickable { menu = d.name }.padding(vertical = 4.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically,
                        ) {
                            SkillDot(all.of(d.name))
                            Text(
                                "${d.name}: missing in ${d.missing} of ${found.total} jobs" +
                                    (if (d.plus > 0) ", nice to have in ${d.plus} more" else "") +
                                    (if (after != null && all.of(after).isGap) " · builds on $after" else "") +
                                    if (d.onlyGap >= 2) " · the only gap in ${d.onlyGap} jobs" else "",
                                style = Type.body,
                            )
                        }
                    }
                }
                Quiet("Circle size is demand. Filled: on your resume. Ringed: you know it. Grey: learning. Hollow: missing.")
            }
        }
        items(visible.map { it.area }.distinct(), key = { "area:$it" }) { area ->
            val mine = visible.filter { it.area == area }
            val have = mine.count { all.of(it.name) == SkillState.Resume || all.of(it.name) == SkillState.Known }
            Panel {
                Heading("$area · $have of ${mine.size}")
                branches(mine) { found.skills[it]?.asked ?: 0 }.forEach { (skill, depth) ->
                    val count = found.skills[skill.name]?.asked ?: 0
                    val share = if (found.total > 0) (count * 100.0 / found.total).roundToInt() else 0
                    Row(
                        Modifier.fillMaxWidth().clickable { menu = skill.name }.padding(start = (depth * 18).dp, top = 4.dp, bottom = 4.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically,
                    ) {
                        // Area, not width, follows the demand.
                        SkillDot(all.of(skill.name), (8 + 12 * sqrt(if (most > 0) count.toDouble() / most else 0.0)).roundToInt())
                        Text(skill.name, style = Type.body, modifier = Modifier.weight(1f))
                        Quiet("$share%")
                    }
                }
            }
        }
        if (every.size > visible.size) item(key = "more") {
            LButton("Show ${every.size - visible.size} more", { more = true }, Modifier.fillMaxWidth(), variant = Variant.Ghost)
        }
    }
    menu?.let { name -> SkillSheet(reach, listOf(name), all, null, onSkill) { menu = null } }
    if (editing) skills.data?.let { SkillSet(reach, it) { editing = false } }
}

@Composable
internal fun SkillSet(reach: Reach, skills: Skills, onDismiss: () -> Unit) {
    var q by rememberSaveable { mutableStateOf("") }
    var own by rememberSaveable { mutableStateOf("") }
    val all = states(skills)
    Sheet("My skill set", onDismiss) {
        Quiet("Mark as known only what you could answer questions about in an interview: known skills can go on a tailored resume.")
        LTextField("Search skills", q, { q = it })
        skills.skills.filter { it.name.contains(q.trim(), ignoreCase = true) }.groupBy { it.area }.forEach { (area, list) ->
            Heading(area)
            list.forEach { skill ->
                val state = all.of(skill.name)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    Text(skill.name, style = Type.body, modifier = Modifier.weight(1f))
                    if (state == SkillState.Resume) Quiet("✓ from your resume") else {
                        listOf(Triple("Know", "know", SkillState.Known), Triple("Learning", "learning", SkillState.Learning),
                            Triple("No", null, SkillState.Missing)).forEach { (label, level, of) ->
                            val on = state == of
                            Text(
                                label,
                                style = if (on) Type.body.copy(fontWeight = Type.title.fontWeight) else Type.bodySmall,
                                modifier = Modifier.clickable { reach.repo.markSoon(skill.name, level) }.padding(vertical = 10.dp),
                            )
                        }
                    }
                }
            }
        }
        Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            LTextField("Add another", own, { own = it.take(60) }, Modifier.weight(1f))
            LButton("Add", {
                if (own.isNotBlank()) reach.repo.markSoon(own.trim(), "know")
                own = ""
            }, Modifier.width(96.dp))
        }
        LButton("Done", onDismiss, Modifier.fillMaxWidth(), variant = Variant.Primary)
    }
}
