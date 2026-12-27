package dev.lesfric.feature.collect

import org.json.JSONObject

/** What an app, site or project counts as. */
data class Rule(
    val id: String?,
    /** `app`, `site` or `detail`, which is a project. */
    val by: String,
    val value: String,
    /** `activity`, `helper` or `ignore`. */
    val kind: String,
    val label: String?,
    val categoryId: String?,
    val taskId: String?,
    val minMinutes: Int?,
    val shortCategoryId: String?,
    /** Its drafts are approved without asking. */
    val auto: Boolean = false,
)

/** Something used lately. */
data class AppUse(val by: String, val value: String, val label: String, val minutes: Long)

data class TimerSettings(val confirmMinutes: Int, val returnMinutes: Double, val idleMinutes: Int)

internal fun ruleOf(json: JSONObject): Rule {
    fun text(name: String) = if (json.isNull(name)) null else json.getString(name)
    val match = json.getJSONObject("match")
    return Rule(
        text("id"), match.getString("by"), match.getString("value"), json.getString("kind"),
        text("label"), text("categoryId"), text("taskId"),
        if (json.isNull("minMinutes")) null else json.getInt("minMinutes"),
        text("shortCategoryId"), json.optBoolean("auto"),
    )
}

internal fun ruleJson(rule: Rule): JSONObject = JSONObject()
    .put("match", JSONObject().put("by", rule.by).put("value", rule.value))
    .put("kind", rule.kind)
    .put("label", rule.label ?: JSONObject.NULL)
    .put("categoryId", rule.categoryId ?: JSONObject.NULL)
    .put("taskId", rule.taskId ?: JSONObject.NULL)
    .put("minMinutes", rule.minMinutes ?: JSONObject.NULL)
    .put("shortCategoryId", rule.shortCategoryId ?: JSONObject.NULL)
    // Left out when off, so a server that doesn't know it yet still takes the rule.
    .apply { if (rule.auto) put("auto", true) }
