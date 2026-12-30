package dev.lesfric.core.network

import kotlinx.serialization.Serializable
import retrofit2.http.GET
import retrofit2.http.Path
import retrofit2.http.Query

@Serializable
data class StatRow(
    val id: String,
    val label: String,
    val value: String,
    val note: String? = null,
    /** From -1 to 1, for a bar either side of a middle. */
    val score: Double? = null,
    val thin: Boolean = false,
    val personId: String? = null,
)

@Serializable
data class StatPanel(val id: String, val title: String, val hint: String, val empty: String, val rows: List<StatRow>)

@Serializable
data class Stats(val panels: List<StatPanel>)

@Serializable
data class GoalBar(val label: String, val minutes: Int)

/** How the goals fared in a period. Minutes are focused time: time × focus. */
@Serializable
data class GoalReport(
    val focusedMinutes: Int,
    val trackedMinutes: Int,
    val previousFocusedMinutes: Int? = null,
    val share: Int? = null,
    val daysWorked: Int,
    val days: Int,
    val tasksDone: Int,
    val series: List<GoalBar>,
    val panels: List<StatPanel>,
)

interface StatsApi {
    @GET("stats/goal-report")
    suspend fun goals(
        @Query("from") from: String,
        @Query("to") to: String,
        @Query("beforeFrom") beforeFrom: String?,
        @Query("beforeTo") beforeTo: String?,
    ): GoalReport

    @GET("stats/{section}")
    suspend fun section(
        @Path("section") section: String,
        @Query("range") range: String,
        @Query("min") min: Int,
        @Query("fade") fade: Int,
        @Query("asOf") asOf: String?,
    ): Stats

    @GET("stats/person/{id}")
    suspend fun person(
        @Path("id") id: String,
        @Query("range") range: String,
        @Query("min") min: Int,
        @Query("fade") fade: Int,
        @Query("asOf") asOf: String?,
    ): Stats
}
