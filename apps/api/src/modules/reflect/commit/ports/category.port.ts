import type { Tx } from '../../../../shared/db/unit-of-work.js';

/** Categories belong to Chronicle. Commit only stores which one a goal has. */
export interface CategoryPort {
  /** Throws unless the category exists, belongs to the user and isn't archived. */
  assertUsable(userId: string, categoryId: string, tx: Tx): Promise<void>;
}
