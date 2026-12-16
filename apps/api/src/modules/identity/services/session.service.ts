import type { Config } from '../../../config/env.js';
import { NotFoundError, UnauthenticatedError } from '../../../shared/errors/app-error.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Logger } from '../../../shared/logger.js';
import type { Clock } from '../../../shared/time/clock.js';
import type { Session } from '../domain/session.js';
import type { SessionRepository } from '../repositories/session.repository.js';
import { generateRefreshToken, hashToken } from './token-crypto.js';

const DAY_MS = 86_400_000;

export interface SessionGrant {
  session: Session;
  refreshToken: string;
}

export class SessionService {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly config: Pick<Config, 'REFRESH_TOKEN_TTL_DAYS'>,
    private readonly logger: Logger,
  ) {}

  async start(userId: string, userAgent: string | null): Promise<SessionGrant> {
    const now = this.clock.now();
    const refreshToken = generateRefreshToken();
    const session = await this.sessions.create({
      id: this.ids.next(),
      userId,
      refreshTokenHash: hashToken(refreshToken),
      expiresAt: this.expiryFrom(now),
      lastUsedAt: now,
      userAgent,
    });
    return { session, refreshToken };
  }

  async refresh(refreshToken: string): Promise<SessionGrant> {
    const hash = hashToken(refreshToken);
    const session = await this.sessions.findByRefreshHash(hash);
    if (!session) {
      const reused = await this.sessions.findByPreviousRefreshHash(hash);
      if (reused) {
        this.logger.warn({ sessionId: reused.id }, 'refresh token reuse detected; session revoked');
        await this.sessions.delete(reused.userId, reused.id);
      }
      throw invalid();
    }

    const now = this.clock.now();
    if (session.expiresAt <= now) {
      await this.sessions.delete(session.userId, session.id);
      throw invalid();
    }

    const nextToken = generateRefreshToken();
    const next = {
      refreshTokenHash: hashToken(nextToken),
      previousRefreshTokenHash: hash,
      expiresAt: this.expiryFrom(now),
      lastUsedAt: now,
    };
    if (!(await this.sessions.rotate(session.id, hash, next))) throw invalid();
    return { session: { ...session, ...next }, refreshToken: nextToken };
  }

  async list(userId: string): Promise<Session[]> {
    const now = this.clock.now();
    // The TTL index deletes lazily, so expired rows can still be around for a minute.
    return (await this.sessions.listByUser(userId)).filter((s) => s.expiresAt > now);
  }

  async revoke(userId: string, id: string): Promise<void> {
    if (!(await this.sessions.delete(userId, id))) throw new NotFoundError('Session', id);
  }

  revokeOthers(userId: string, keepId: string): Promise<void> {
    return this.sessions.deleteAllForUserExcept(userId, keepId);
  }

  private expiryFrom(now: Date): Date {
    return new Date(now.getTime() + this.config.REFRESH_TOKEN_TTL_DAYS * DAY_MS);
  }
}

const invalid = () => new UnauthenticatedError('Invalid or expired refresh token');
