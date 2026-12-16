import type { NewSession, Session } from '../../domain/session.js';
import type { SessionDoc, SessionModel } from '../../models/session.model.js';
import type { SessionRepository } from '../session.repository.js';

function toSession(doc: SessionDoc): Session {
  return {
    id: doc._id,
    userId: doc.userId,
    refreshTokenHash: doc.refreshTokenHash,
    previousRefreshTokenHash: doc.previousRefreshTokenHash,
    expiresAt: doc.expiresAt,
    lastUsedAt: doc.lastUsedAt,
    userAgent: doc.userAgent,
    createdAt: doc.createdAt,
  };
}

export class MongoSessionRepository implements SessionRepository {
  constructor(private readonly model: SessionModel) {}

  async create(session: NewSession): Promise<Session> {
    const { id, ...fields } = session;
    const doc = await this.model.create({ _id: id, ...fields });
    return toSession(doc.toObject());
  }

  async findByRefreshHash(hash: string): Promise<Session | null> {
    const doc = await this.model.findOne({ refreshTokenHash: hash }).lean<SessionDoc>();
    return doc ? toSession(doc) : null;
  }

  async findByPreviousRefreshHash(hash: string): Promise<Session | null> {
    const doc = await this.model.findOne({ previousRefreshTokenHash: hash }).lean<SessionDoc>();
    return doc ? toSession(doc) : null;
  }

  async rotate(
    id: string,
    expectedCurrentHash: string,
    next: Pick<
      Session,
      'refreshTokenHash' | 'previousRefreshTokenHash' | 'expiresAt' | 'lastUsedAt'
    >,
  ): Promise<boolean> {
    const res = await this.model.updateOne(
      { _id: id, refreshTokenHash: expectedCurrentHash },
      { $set: next },
    );
    return res.modifiedCount === 1;
  }

  async listByUser(userId: string): Promise<Session[]> {
    const docs = await this.model.find({ userId }).sort({ lastUsedAt: -1 }).lean<SessionDoc[]>();
    return docs.map(toSession);
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const res = await this.model.deleteOne({ _id: id, userId });
    return res.deletedCount === 1;
  }

  async deleteAllForUserExcept(userId: string, keepId: string): Promise<void> {
    await this.model.deleteMany({ userId, _id: { $ne: keepId } });
  }
}
