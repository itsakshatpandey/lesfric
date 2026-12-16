import type { NewSession, Session } from '../domain/session.js';

export interface SessionRepository {
  create(session: NewSession): Promise<Session>;
  findByRefreshHash(hash: string): Promise<Session | null>;
  findByPreviousRefreshHash(hash: string): Promise<Session | null>;
  /** Compare-and-set. Returns false if `expectedCurrentHash` is no longer the current hash. */
  rotate(
    id: string,
    expectedCurrentHash: string,
    next: Pick<
      Session,
      'refreshTokenHash' | 'previousRefreshTokenHash' | 'expiresAt' | 'lastUsedAt'
    >,
  ): Promise<boolean>;
  listByUser(userId: string): Promise<Session[]>;
  delete(userId: string, id: string): Promise<boolean>;
  deleteAllForUserExcept(userId: string, keepId: string): Promise<void>;
}
