package dev.lesfric.feature.reflect.day

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/** One thing to remind about. [key] is the same each time it is worked out, so it is sent once. */
data class Reminder(val key: String, val at: Long, val title: String, val text: String, val taskId: String?)

/** A reminder this late is still worth sending; an older one is let go. */
const val REMINDER_GRACE_MS = 30 * 60_000L

/**
 * The reminders from yesterday's last minutes to the end of tomorrow: plans at a time, plans that
 * follow a timer, and tasks given a time on the calendar. A task already being timed needs none.
 */
internal fun remindersOf(
    plans: List<IfThen>,
    blocks: List<Scheduled>,
    entries: List<Entry>,
    today: String,
    zone: ZoneId,
): List<Reminder> {
    val running = entries.firstOrNull { it.end == null }?.tasks?.map { it.id }.orEmpty().toSet()
    val days = listOf(LocalDate.parse(today), LocalDate.parse(today).plusDays(1))
    fun at(date: LocalDate, minute: Int) = date.atStartOfDay(zone).plusMinutes(minute.toLong()).toInstant().toEpochMilli()
    val active = plans.filter { it.active && (it.taskId == null || it.taskId !in running) }

    val timed = active.filter { it.trigger == "time" && it.minute != null }.flatMap { plan ->
        days.filter { it.dayOfWeek.value in plan.days && (plan.until == null || it.toString() <= plan.until) }.map { date ->
            Reminder("plan:${plan.id}:$date", at(date, plan.minute!!), plan.label, "You planned this for ${clockOfMinute(plan.minute)}", plan.taskId)
        }
    }
    val after = active.filter { it.trigger == "after" }.flatMap { plan ->
        entries.filter { e -> e.end != null && e.shares().any { it.categoryId == plan.afterCategoryId } }.map {
            Reminder("after:${plan.id}:${it.id}", Instant.parse(it.end).toEpochMilli(), plan.label, "That’s done. This was next.", plan.taskId)
        }
    }
    val scheduled = blocks.filter { it.start != null && !it.done && it.task.id !in running }.map {
        Reminder("block:${it.id}:${it.date}", at(LocalDate.parse(it.date), it.start!!), it.task.name, "On your calendar for ${clockOfMinute(it.start)}", it.task.id)
    }
    return (timed + after + scheduled).sortedBy { it.at }
}

/** Those to send now, leaving out what has been sent. */
fun dueNow(reminders: List<Reminder>, sent: Set<String>, now: Long): List<Reminder> =
    reminders.filter { it.key !in sent && it.at <= now && now - it.at <= REMINDER_GRACE_MS }

/** When to look again: at the next one still to come, and at least every [every] regardless. */
fun nextCheck(reminders: List<Reminder>, now: Long, every: Long): Long =
    minOf(reminders.firstOrNull { it.at > now }?.at ?: Long.MAX_VALUE, now + every)

/** When the week just gone is asked about, on a Monday. */
private const val REVIEW_MINUTE = 9 * 60

/** Monday morning's nudge, if today or tomorrow is one. [pending] is whether the week before today's is unreviewed. */
internal fun reviewReminder(today: String, pending: Boolean, zone: ZoneId): Reminder? {
    val date = listOf(LocalDate.parse(today), LocalDate.parse(today).plusDays(1)).firstOrNull { it.dayOfWeek.value == 1 } ?: return null
    // Tomorrow's is only there to set the alarm: it is asked again on the day.
    if (date.toString() == today && !pending) return null
    val at = date.atStartOfDay(zone).plusMinutes(REVIEW_MINUTE.toLong()).toInstant().toEpochMilli()
    return Reminder("review:$date", at, "Review last week", "See how it went and set this week’s targets.", null)
}
