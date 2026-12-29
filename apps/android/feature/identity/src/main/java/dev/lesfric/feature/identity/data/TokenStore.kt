package dev.lesfric.feature.identity.data

import dev.lesfric.core.network.json
import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.first

/** Where the refresh token survives app restarts. */
interface TokenStore {
    suspend fun read(): String?
    suspend fun write(token: String?)
    /** Who the token belongs to, so that the app can open before the server has answered. */
    suspend fun readUser(): User?
    /** Writing no token forgets the user too. */
    suspend fun writeUser(user: User)
}

private val Context.authStore by preferencesDataStore("auth")
private val REFRESH = stringPreferencesKey("refreshToken")
private val USER = stringPreferencesKey("user")

class DataStoreTokenStore(private val context: Context) : TokenStore {
    override suspend fun read(): String? = context.authStore.data.first()[REFRESH]
    override suspend fun write(token: String?) {
        context.authStore.edit {
            if (token == null) {
                it.remove(REFRESH)
                it.remove(USER)
            } else it[REFRESH] = token
        }
    }
    override suspend fun readUser(): User? = context.authStore.data.first()[USER]?.let {
        // Written by another version. The server says who it is.
        runCatching { json.decodeFromString(User.serializer(), it) }.getOrNull()
    }
    override suspend fun writeUser(user: User) {
        context.authStore.edit { it[USER] = json.encodeToString(User.serializer(), user) }
    }
}
