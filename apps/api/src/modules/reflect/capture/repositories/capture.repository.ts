import type { Tx } from '../../../../shared/db/unit-of-work.js';
import type {
  Feeling,
  FeelingType,
  NewFeeling,
  NewFeelingType,
  NewThought,
  Thought,
} from '../domain/types.js';

export interface FeelingTypeRepository {
  list(userId: string): Promise<FeelingType[]>;
  findById(userId: string, id: string): Promise<FeelingType | null>;
  /** Throws `ConflictError('FEELING_EXISTS')` if the user already has one with this name. */
  create(type: NewFeelingType): Promise<FeelingType>;
  /** Throws `ConflictError('FEELING_EXISTS')` if the new name is taken. */
  update(
    userId: string,
    id: string,
    patch: Partial<Pick<FeelingType, 'name' | 'color' | 'tone'>>,
  ): Promise<FeelingType | null>;
  delete(userId: string, id: string): Promise<boolean>;
}

/** Feelings and thoughts are stored the same way: dated records that can name people. */
export interface EntryLikeRepository<T, TNew> {
  /** Newest first. `from` is included and `to` is not. */
  list(
    userId: string,
    filter: {
      personId?: string;
      eventId?: string;
      linked?: boolean;
      /** Thoughts only. */
      actionable?: boolean;
      from?: Date;
      to?: Date;
    },
  ): Promise<T[]>;
  findById(userId: string, id: string): Promise<T | null>;
  create(record: TNew): Promise<T>;
  update(userId: string, id: string, patch: Partial<TNew>): Promise<T | null>;
  delete(userId: string, id: string): Promise<boolean>;
  detachPerson(userId: string, personId: string, tx: Tx): Promise<void>;
  detachEvent(userId: string, eventId: string, tx: Tx): Promise<void>;
}

export interface FeelingRepository extends EntryLikeRepository<Feeling, NewFeeling> {
  existsOfType(userId: string, feelingTypeId: string): Promise<boolean>;
}

export type ThoughtRepository = EntryLikeRepository<Thought, NewThought>;
