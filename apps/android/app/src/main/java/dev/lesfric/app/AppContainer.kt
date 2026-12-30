package dev.lesfric.app

import dev.lesfric.core.network.Remembered
import java.io.File
import android.content.Context
import dev.lesfric.core.network.StatsApi
import dev.lesfric.core.network.createRetrofit
import dev.lesfric.feature.identity.data.AuthRepository
import dev.lesfric.feature.identity.data.DataStoreTokenStore
import dev.lesfric.feature.reach.ReachRepository
import dev.lesfric.feature.record.RecordRepository
import dev.lesfric.feature.reflect.album.AlbumRepository
import dev.lesfric.feature.reflect.chronicle.data.ChronicleRepository
import dev.lesfric.feature.reflect.commit.data.CommitRepository
import dev.lesfric.feature.reflect.capture.data.CaptureRepository
import dev.lesfric.feature.reflect.connect.data.ConnectRepository
import dev.lesfric.feature.reflect.day.DayRepository

/** Composition root: the only place where concrete implementations are chosen and wired. */
class AppContainer(context: Context, val baseUrl: String) {
    init {
        Remembered.keepIn(File(context.applicationContext.noBackupFilesDir, "remembered"))
    }

    val auth = AuthRepository(baseUrl, DataStoreTokenStore(context.applicationContext))
    val stats: StatsApi = createRetrofit(baseUrl, auth).create(StatsApi::class.java)
    val record = RecordRepository(createRetrofit(baseUrl, auth))
    // Reading feeds and asking Claude take minutes.
    val reach = ReachRepository(createRetrofit(baseUrl, auth), createRetrofit(baseUrl, auth, readSeconds = 260))
    val album = AlbumRepository(createRetrofit(baseUrl, auth))
    val commit = CommitRepository(createRetrofit(baseUrl, auth))
    val chronicle: ChronicleRepository = ChronicleRepository(createRetrofit(baseUrl, auth), onWrite = {
        commit.invalidate()
        connect.invalidate()
    })
    // An interaction can create a time entry, and people show up on entries.
    val connect: ConnectRepository = ConnectRepository(createRetrofit(baseUrl, auth), onWrite = { chronicle.invalidate() })
    // Feelings and thoughts feed Connect's statistics.
    val capture = CaptureRepository(createRetrofit(baseUrl, auth), onWrite = {
        connect.invalidate()
        // A thought can be turned into a task.
        commit.invalidate()
    })
    // The day page writes tasks and feelings itself.
    val day = DayRepository(createRetrofit(baseUrl, auth), onWrite = {
        commit.invalidate()
        connect.invalidate()
    })
}
