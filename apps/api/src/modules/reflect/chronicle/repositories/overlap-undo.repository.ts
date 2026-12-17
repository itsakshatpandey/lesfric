import type { Tx } from '../../../../shared/db/unit-of-work.js';
import type { OverlapUndo } from '../domain/types.js';

export interface OverlapUndoRepository {
  create(undo: OverlapUndo, tx: Tx): Promise<void>;
  /** Removes and returns the record, so it can only be used once. */
  take(userId: string, id: string, tx: Tx): Promise<OverlapUndo | null>;
}
