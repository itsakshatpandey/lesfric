import { jwtVerify, SignJWT } from 'jose';
import type { Config } from '../../../config/env.js';
import { UnauthenticatedError } from '../../../shared/errors/app-error.js';
import type { Clock } from '../../../shared/time/clock.js';

const ISSUER = 'lesfric-api';
const AUDIENCE = 'lesfric-web';

export interface AccessTokenPayload {
  userId: string;
  sessionId: string;
  timezone: string;
}

export class TokenService {
  private readonly key: Uint8Array;

  constructor(
    private readonly config: Pick<Config, 'JWT_SECRET' | 'ACCESS_TOKEN_TTL_SECONDS'>,
    private readonly clock: Clock,
  ) {
    this.key = new TextEncoder().encode(config.JWT_SECRET);
  }

  async signAccessToken(payload: AccessTokenPayload): Promise<{ token: string; expiresAt: Date }> {
    const iat = Math.floor(this.clock.now().getTime() / 1000);
    const exp = iat + this.config.ACCESS_TOKEN_TTL_SECONDS;
    const token = await new SignJWT({ sid: payload.sessionId, tz: payload.timezone })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(payload.userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt(iat)
      .setExpirationTime(exp)
      .sign(this.key);
    return { token, expiresAt: new Date(exp * 1000) };
  }

  async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        issuer: ISSUER,
        audience: AUDIENCE,
        algorithms: ['HS256'],
        clockTolerance: 5,
        currentDate: this.clock.now(),
        requiredClaims: ['sub', 'sid', 'tz', 'exp'],
      });
      const { sub, sid, tz } = payload;
      if (!sub || typeof sid !== 'string' || typeof tz !== 'string') throw new Error('claims');
      return { userId: sub, sessionId: sid, timezone: tz };
    } catch {
      throw new UnauthenticatedError('Invalid or expired access token');
    }
  }
}
