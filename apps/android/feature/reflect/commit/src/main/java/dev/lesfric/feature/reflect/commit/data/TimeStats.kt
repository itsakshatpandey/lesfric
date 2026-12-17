package dev.lesfric.feature.reflect.commit.data

data class TimePoint(val label: String, val minutes: Int)

data class TimeSlice(val name: String, val minutes: Int)

/**
 * Where the time charts get their data. Chronicle will implement this once it exists;
 * until then [available] is false and the charts show an empty state.
 */
interface TimeStatsSource {
    val available: Boolean
    suspend fun series(goalId: String, range: String): List<TimePoint>
    suspend fun breakdown(goalId: String, range: String): List<TimeSlice>
    /** All the time ever tracked on each task, in minutes, by task id. */
    suspend fun taskTotals(): Map<String, Int>
}

object NoTimeStats : TimeStatsSource {
    override val available = false
    override suspend fun series(goalId: String, range: String) = emptyList<TimePoint>()
    override suspend fun breakdown(goalId: String, range: String) = emptyList<TimeSlice>()
    override suspend fun taskTotals() = emptyMap<String, Int>()
}
