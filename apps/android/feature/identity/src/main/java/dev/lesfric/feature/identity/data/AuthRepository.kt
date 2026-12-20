package dev.lesfric.feature.identity.data

import dev.lesfric.core.network.AccessTokens
import dev.lesfric.core.network.ApiError
import dev.lesfric.core.network.api
import dev.lesfric.core.network.createRetrofit
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

sealed interface SessionState {
    data object Loading : SessionState
    data object SignedOut : SessionState
    data class SignedIn(val user: User) : SessionState
    data class Failed(val message: String) : SessionState
}

/**
 * Owns the session. The access token lives in memory, the refresh token in [store].
 * Refresh tokens are single-use and reusing one revokes the session, so refreshes run
 * one at a time.
 */
class AuthRepository(baseUrl: String, private val store: TokenStore) : AccessTokens {
    private val plain = createRetrofit(baseUrl).create(AuthService::class.java)
    private val authed = createRetrofit(baseUrl, this).create(AuthService::class.java)
    private val lock = Mutex()
    @Volatile private var accessToken: String? = null

    private val _state = MutableStateFlow<SessionState>(SessionState.Loading)
    val state: StateFlow<SessionState> = _state.asStateFlow()

    override fun current(): String? = accessToken

    override suspend fun refresh(): String? {
        val stale = accessToken
        return lock.withLock {
            // Someone else refreshed while this caller waited for the lock.
            if (accessToken != stale && accessToken != null) return@withLock accessToken
            rotate()?.accessToken
        }
    }

    private suspend fun rotate(): TokenResponse? {
        val token = store.read() ?: return null.also { signedOut() }
        return try {
            accept(api { plain.refresh(RefreshBody(token)) })
        } catch (e: ApiError) {
            if (e.status == 401 || e.status == 400) signedOut()
            if (e.status == 0) throw e
            null
        }
    }

    /** Restores the session from the stored refresh token. */
    suspend fun restore() {
        try {
            lock.withLock { rotate() }
            if (_state.value == SessionState.Loading) signedOut()
        } catch (e: ApiError) {
            _state.value = SessionState.Failed(e.display)
        }
    }

    suspend fun login(email: String, password: String) {
        accept(api { plain.login(LoginBody(email.trim(), password)) })
    }

    suspend fun register(email: String, password: String, displayName: String, timezone: String) {
        accept(api { plain.register(RegisterBody(email.trim(), password, displayName.trim(), timezone)) })
    }

    suspend fun updateProfile(displayName: String, timezone: String) {
        api { authed.updateMe(UpdateMeBody(displayName.trim(), timezone)) }
        // The access token carries the timezone, so it has to be issued again.
        lock.withLock { rotate() }
    }

    suspend fun changePassword(current: String, new: String) {
        api {
            val res = authed.changePassword(PasswordBody(current, new))
            if (!res.isSuccessful) throw retrofit2.HttpException(res)
        }
    }

    suspend fun logout() {
        try {
            api { authed.logout() }
        } catch (_: ApiError) {
            // Signing out locally is what matters; the session expires on its own.
        } finally {
            signedOut()
        }
    }

    private suspend fun accept(res: TokenResponse): TokenResponse {
        accessToken = res.accessToken
        store.write(res.refreshToken)
        _state.value = SessionState.SignedIn(res.user)
        return res
    }

    private suspend fun signedOut() {
        accessToken = null
        store.write(null)
        _state.value = SessionState.SignedOut
    }
}
