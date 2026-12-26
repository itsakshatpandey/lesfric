import type { Tx } from '../../../shared/db/unit-of-work.js';

/** Asked before a category is deleted. Implemented by Capture. */
export interface CategoryUsagePort {
  /** Throws `ConflictError` if something elsewhere can't do without the category. */
  assertUnused(userId: string, categoryId: string, tx: Tx): Promise<void>;
}

/** Where finished time entries are written down. Implemented by Capture's journal. */
export interface JournalPort {
  /** Puts the time entry on the category's page for that day, creating the page if there is none. */
  append(userId: string, categoryId: string, date: string, entryId: string, tx: Tx): Promise<void>;
}

/** The ways of interacting a user has added. Implemented by Connect. */
export interface MediumPort {
  /** Throws `NotFoundError` for an id that isn't one of the user's mediums. */
  assertExists(userId: string, medium: string | null | undefined, tx?: Tx): Promise<void>;
}

/** What Chronicle needs to know about people. Implemented by Connect. */
export interface PeoplePort {
  /** Throws `NotFoundError` unless every id is one of the user's people. */
  assertExist(userId: string, personIds: readonly string[], tx?: Tx): Promise<void>;
}
