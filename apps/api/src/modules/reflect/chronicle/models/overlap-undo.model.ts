import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../../shared/db/schema-helpers.js';
import type { OverlapUndo } from '../domain/types.js';

export type OverlapUndoDoc = Omit<OverlapUndo, 'id'> & { _id: string };
export type OverlapUndoModel = Model<OverlapUndoDoc>;

export function createOverlapUndoModel(conn: Connection): OverlapUndoModel {
  const schema = new Schema<OverlapUndoDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      before: { type: Schema.Types.Mixed, required: true },
      after: { type: Schema.Types.Mixed, required: true },
      expiresAt: { type: Date, required: true },
    },
    baseSchemaOptions,
  );
  schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  return conn.model<OverlapUndoDoc>('OverlapUndo', schema, 'overlap_undos');
}
