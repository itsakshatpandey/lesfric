import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../../shared/db/schema-helpers.js';
import type { Category } from '../domain/types.js';

/** `autoJournal` is missing from categories made before it existed. */
export type CategoryDoc = Omit<Category, 'id' | 'autoJournal' | 'leisure'> & {
  _id: string;
  nameKey: string;
  autoJournal?: boolean;
  leisure?: boolean;
};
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
      autoJournal: { type: Boolean, default: false },
      leisure: { type: Boolean, default: false },
    },
    baseSchemaOptions,
  );
  schema.index({ userId: 1, nameKey: 1 }, { unique: true });
  return conn.model<CategoryDoc>('Category', schema, 'categories');
}
