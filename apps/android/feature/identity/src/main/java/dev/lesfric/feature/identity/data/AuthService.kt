package dev.lesfric.feature.identity.data

import kotlinx.serialization.Serializable
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.POST

@Serializable
data class User(val id: String, val email: String, val displayName: String, val timezone: String, val createdAt: String)

@Serializable
internal data class TokenResponse(
    val accessToken: String,
    val accessTokenExpiresAt: String,
    val refreshToken: String,
    val refreshTokenExpiresAt: String,
    val user: User,
)

@Serializable
internal data class LoginBody(val email: String, val password: String)

@Serializable
internal data class RegisterBody(val email: String, val password: String, val displayName: String, val timezone: String)

@Serializable
internal data class RefreshBody(val refreshToken: String)

@Serializable
internal data class UpdateMeBody(val displayName: String, val timezone: String)

@Serializable
internal data class PasswordBody(val currentPassword: String, val newPassword: String)

internal interface AuthService {
    @retrofit2.http.PATCH("users/me") suspend fun updateMe(@Body body: UpdateMeBody): User
    @retrofit2.http.PUT("users/me/password") suspend fun changePassword(@Body body: PasswordBody): retrofit2.Response<Unit>
    @POST("users") suspend fun register(@Body body: RegisterBody): TokenResponse
    @POST("sessions") suspend fun login(@Body body: LoginBody): TokenResponse
    @POST("sessions/refresh") suspend fun refresh(@Body body: RefreshBody): TokenResponse
    @DELETE("sessions/current") suspend fun logout(): retrofit2.Response<Unit>
}
