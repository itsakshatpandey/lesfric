import { sessionOf } from '../../../../../shared/db/mongo-unit-of-work.js';
import { isDuplicateKeyError } from '../../../../../shared/db/schema-helpers.js';
import type { Tx } from '../../../../../shared/db/unit-of-work.js';
import { ConflictError } from '../../../../../shared/errors/app-error.js';
import type { Category, NewCategory } from '../../domain/types.js';
import type { CategoryDoc, CategoryModel } from '../../models/category.model.js';
import type { CategoryPatch, CategoryRepository } from '../category.repository.js';

function toCategory(doc: CategoryDoc): Category {
  return {
    id: doc._id,
    userId: doc.userId,
    name: doc.name,
    color: doc.color,
    archivedAt: doc.archivedAt,
    autoJournal: doc.autoJournal ?? false,
    leisure: doc.leisure ?? false,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

const exists = () =>
  new ConflictError('CATEGORY_EXISTS', 'You already have a category with that name');

export class MongoCategoryRepository implements CategoryRepository {
  constructor(private readonly model: CategoryModel) {}

  async list(userId: string): Promise<Category[]> {
    const docs = await this.model.find({ userId }).sort({ nameKey: 1 }).lean<CategoryDoc[]>();
    return docs.map(toCategory);
  }

  async findById(userId: string, id: string, tx?: Tx): Promise<Category | null> {
    const doc = await this.model
      .findOne({ _id: id, userId })
      .session(sessionOf(tx) ?? null)
      .lean<CategoryDoc>();
    return doc ? toCategory(doc) : null;
  }

  async create(category: NewCategory, tx?: Tx): Promise<Category> {
    const { id, ...fields } = category;
    try {
      const [doc] = await this.model.create(
        [{ _id: id, ...fields, nameKey: fields.name.toLowerCase() }],
        { session: sessionOf(tx) },
      );
      if (!doc) throw new Error('Category was not created');
      return toCategory(doc.toObject());
    } catch (err) {
      if (isDuplicateKeyError(err)) throw exists();
      throw err;
    }
  }

  async update(userId: string, id: string, patch: CategoryPatch, tx?: Tx) {
    try {
      const doc = await this.model
        .findOneAndUpdate(
          { _id: id, userId },
          { $set: { ...patch, ...(patch.name && { nameKey: patch.name.toLowerCase() }) } },
          { returnDocument: 'after' },
        )
        .session(sessionOf(tx) ?? null)
        .lean<CategoryDoc>();
      return doc ? toCategory(doc) : null;
    } catch (err) {
      if (isDuplicateKeyError(err)) throw exists();
      throw err;
    }
  }

  async delete(userId: string, id: string, tx?: Tx): Promise<boolean> {
    const res = await this.model.deleteOne({ _id: id, userId }, { session: sessionOf(tx) });
    return res.deletedCount === 1;
  }
}
