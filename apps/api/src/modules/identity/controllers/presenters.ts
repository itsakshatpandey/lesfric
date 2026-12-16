import type { SessionResponse, TokenResponse, UserResponse } from '@lesfric/contracts';
import type { Session } from '../domain/session.js';
import type { User } from '../domain/user.js';
import type { TokenResult } from '../services/auth.service.js';

export function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    timezone: user.timezone,
    createdAt: user.createdAt.toISOString(),
  };
}

export function toTokenResponse(result: TokenResult): TokenResponse {
  return {
    accessToken: result.accessToken,
    accessTokenExpiresAt: result.accessTokenExpiresAt.toISOString(),
    refreshToken: result.refreshToken,
    refreshTokenExpiresAt: result.refreshTokenExpiresAt.toISOString(),
    user: toUserResponse(result.user),
  };
}

export function toSessionResponse(session: Session, currentId: string): SessionResponse {
  return {
    id: session.id,
    userAgent: session.userAgent,
    createdAt: session.createdAt.toISOString(),
    lastUsedAt: session.lastUsedAt.toISOString(),
    isCurrent: session.id === currentId,
  };
}
