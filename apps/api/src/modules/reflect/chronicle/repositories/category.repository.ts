import type { Tx } from '../../../../shared/db/unit-of-work.js';
import type { Category, NewCategory } from '../domain/types.js';

export type CategoryPatch = Partial<
  Pick<Category, 'name' | 'color' | 'archivedAt' | 'autoJournal' | 'leisure'>
>;

export interface CategoryRepository {
  list(userId: string): Promise<Category[]>;
  findById(userId: string, id: string, tx?: Tx): Promise<Category | null>;
  /** Throws `ConflictError('CATEGORY_EXISTS')` if the user already has one with this name. */
  create(category: NewCategory, tx?: Tx): Promise<Category>;
  /** Throws `ConflictError('CATEGORY_EXISTS')` if the new name is taken. */
  update(userId: string, id: string, patch: CategoryPatch, tx?: Tx): Promise<Category | null>;
  delete(userId: string, id: string, tx?: Tx): Promise<boolean>;
}
