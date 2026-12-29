import type { Tx } from '../../../shared/db/unit-of-work.js';

/** A feeling as other modules see it, with its tone resolved. */
export interface FeelingInfo {
  at: Date;
  tone: number;
  personIds: string[];
}

/** Capture's surface for other Reflect submodules. */
export interface CaptureApi {
  /** All of them, or those in [from, to). */
  listFeelings(userId: string, range?: { from: Date; to: Date }): Promise<FeelingInfo[]>;
  listThoughts(
    userId: string,
    range?: { from: Date; to: Date },
  ): Promise<{ at: Date; personIds: string[] }[]>;
  /** Takes a deleted person off every thought and feeling. The records themselves stay. */
  detachPerson(userId: string, personId: string, tx: Tx): Promise<void>;
}
