package dev.lesfric.feature.reflect.commit.data

data class TimePoint(val label: String, val minutes: Int)

data class TimeSlice(val name: String, val minutes: Int)

/** Something written on time spent: the day, how long (null while running), and on which tasks. */
data class TimeNote(val date: String, val minutes: Int?, val title: String?, val description: String, val tasks: List<NotedTask>)

data class NotedTask(val id: String, val name: String, val goalName: String)

/**
 * Where the time charts get their data. Chronicle will implement this once it exists;
 * until then [available] is false and the charts show an empty state.
 */
interface TimeStatsSource {
    val available: Boolean
    suspend fun series(goalId: String, range: String, offset: Int = 0): List<TimePoint>
    suspend fun breakdown(goalId: String, range: String, offset: Int = 0): List<TimeSlice>
    /** All the time ever tracked on each task, in minutes, by task id. */
    suspend fun taskTotals(): Map<String, Int>
    /** What was written on time spent on the goal's tasks, sub-goals included. Newest first. */
    suspend fun notes(goalId: String): List<TimeNote>
}

object NoTimeStats : TimeStatsSource {
    override val available = false
    override suspend fun series(goalId: String, range: String, offset: Int) = emptyList<TimePoint>()
    override suspend fun breakdown(goalId: String, range: String, offset: Int) = emptyList<TimeSlice>()
    override suspend fun taskTotals() = emptyMap<String, Int>()
    override suspend fun notes(goalId: String) = emptyList<TimeNote>()
}
