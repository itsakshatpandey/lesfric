import type { Tx } from '../../../shared/db/unit-of-work.js';

/** Asked before a category is deleted. Implemented by Capture. */
export interface CategoryUsagePort {
  /** Throws `ConflictError` if something elsewhere can't do without the category. */
  assertUnused(userId: string, categoryId: string, tx: Tx): Promise<void>;
}

/** What Chronicle needs to know about people. Implemented by Connect. */
export interface PeoplePort {
  /** Throws `NotFoundError` unless every id is one of the user's people. */
  assertExist(userId: string, personIds: readonly string[], tx?: Tx): Promise<void>;
}
