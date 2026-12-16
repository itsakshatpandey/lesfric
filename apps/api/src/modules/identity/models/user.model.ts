import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../shared/db/schema-helpers.js';
import type { User } from '../domain/user.js';

export type UserDoc = Omit<User, 'id'> & { _id: string; passwordHash: string };
export type UserModel = Model<UserDoc>;

export function createUserModel(conn: Connection): UserModel {
  const schema = new Schema<UserDoc>(
    {
      _id: idField,
      email: { type: String, required: true },
      passwordHash: { type: String, required: true },
      displayName: { type: String, required: true },
      timezone: { type: String, required: true },
    },
    baseSchemaOptions,
  );
  schema.index({ email: 1 }, { unique: true, name: 'uniq_email' });
  return conn.model<UserDoc>('User', schema, 'users');
}
