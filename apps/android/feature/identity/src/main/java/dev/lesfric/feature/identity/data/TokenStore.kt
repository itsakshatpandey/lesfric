package dev.lesfric.feature.identity.data

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.first

/** Where the refresh token survives app restarts. */
interface TokenStore {
    suspend fun read(): String?
    suspend fun write(token: String?)
}

private val Context.authStore by preferencesDataStore("auth")
private val REFRESH = stringPreferencesKey("refreshToken")

class DataStoreTokenStore(private val context: Context) : TokenStore {
    override suspend fun read(): String? = context.authStore.data.first()[REFRESH]
    override suspend fun write(token: String?) {
        context.authStore.edit { if (token == null) it.remove(REFRESH) else it[REFRESH] = token }
    }
}
