package dev.lesfric.feature.collect

import org.json.JSONObject

/** The kinds of row the server takes. The rest of the log stays on the device. */
private val sent = setOf("open", "pause", "site", "screen_off", "shutdown", "startup", "off", "call_start", "call_end")
private val fields = listOf("app", "site", "screen")

/** A log row as it is uploaded, or null if it isn't. `name` gives an app's readable name. */
fun uploadRow(row: JSONObject, name: (String) -> String): JSONObject? {
    val type = row.optString("t")
    if (type !in sent) return null
    val out = JSONObject().put("ts", row.getLong("ts")).put("t", type)
    for (field in fields) if (row.has(field)) out.put(field, row.getString(field).take(200))
    if (type == "open" && row.has("app")) out.put("name", name(row.getString("app")).take(200))
    return out
}
