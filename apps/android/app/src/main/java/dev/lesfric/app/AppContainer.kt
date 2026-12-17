package dev.lesfric.app

import android.content.Context
import dev.lesfric.feature.identity.data.AuthRepository
import dev.lesfric.feature.identity.data.DataStoreTokenStore

/** Composition root: the only place where concrete implementations are chosen and wired. */
class AppContainer(context: Context, val baseUrl: String) {
    val auth = AuthRepository(baseUrl, DataStoreTokenStore(context.applicationContext))
}
