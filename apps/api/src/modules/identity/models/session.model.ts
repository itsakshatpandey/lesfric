import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../shared/db/schema-helpers.js';
import type { Session } from '../domain/session.js';

export type SessionDoc = Omit<Session, 'id'> & { _id: string; updatedAt: Date };
export type SessionModel = Model<SessionDoc>;

export function createSessionModel(conn: Connection): SessionModel {
  const schema = new Schema<SessionDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      refreshTokenHash: { type: String, required: true },
      previousRefreshTokenHash: { type: String, default: null },
      expiresAt: { type: Date, required: true },
      lastUsedAt: { type: Date, required: true },
      userAgent: { type: String, default: null },
    },
    baseSchemaOptions,
  );
  schema.index({ refreshTokenHash: 1 }, { unique: true });
  schema.index({ previousRefreshTokenHash: 1 }, { sparse: true });
  schema.index({ userId: 1 });
  schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  return conn.model<SessionDoc>('Session', schema, 'sessions');
}
