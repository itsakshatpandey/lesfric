package dev.lesfric.app

import android.content.Context
import dev.lesfric.core.network.createRetrofit
import dev.lesfric.feature.identity.data.AuthRepository
import dev.lesfric.feature.identity.data.DataStoreTokenStore
import dev.lesfric.feature.reflect.chronicle.data.ChronicleRepository
import dev.lesfric.feature.reflect.commit.data.CommitRepository

/** Composition root: the only place where concrete implementations are chosen and wired. */
class AppContainer(context: Context, val baseUrl: String) {
    val auth = AuthRepository(baseUrl, DataStoreTokenStore(context.applicationContext))
    val commit = CommitRepository(createRetrofit(baseUrl, auth))
    val chronicle = ChronicleRepository(createRetrofit(baseUrl, auth), onWrite = commit::invalidate)
}
