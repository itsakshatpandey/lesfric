import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../../shared/db/schema-helpers.js';
import type { Photo } from '../domain/types.js';

export type PhotoDoc = Omit<Photo, 'id'> & { _id: string };

export function createPhotoModel(conn: Connection): Model<PhotoDoc> {
  const schema = new Schema<PhotoDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      kind: { type: String, required: true },
      targetId: { type: String, required: true },
      date: { type: String, default: null },
      mimeType: { type: String, required: true },
      size: { type: Number, required: true },
    },
    baseSchemaOptions,
  );
  schema.index({ userId: 1, kind: 1, targetId: 1 });
  schema.index({ userId: 1, date: 1 });
  return conn.model<PhotoDoc>('Photo', schema, 'photos');
}
