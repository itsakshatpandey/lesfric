import type { Tx } from '../../../shared/db/unit-of-work.js';

/** What Chronicle needs to know about people. Implemented by Connect. */
export interface PeoplePort {
  /** Throws `NotFoundError` unless every id is one of the user's people. */
  assertExist(userId: string, personIds: readonly string[], tx?: Tx): Promise<void>;
}
