import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../../shared/db/schema-helpers.js';
import type { Category } from '../domain/types.js';

export type CategoryDoc = Omit<Category, 'id'> & { _id: string; nameKey: string };
export type CategoryModel = Model<CategoryDoc>;

export function createCategoryModel(conn: Connection): CategoryModel {
  const schema = new Schema<CategoryDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      name: { type: String, required: true },
      /** The name in lower case, so "Work" and "work" are the same category. */
      nameKey: { type: String, required: true },
      color: {
        type: String,
        enum: ['slate', 'blue', 'teal', 'green', 'amber', 'orange', 'rose', 'violet'],
        required: true,
      },
      archivedAt: { type: Date, default: null },
    },
    baseSchemaOptions,
  );
  schema.index({ userId: 1, nameKey: 1 }, { unique: true });
  return conn.model<CategoryDoc>('Category', schema, 'categories');
}
