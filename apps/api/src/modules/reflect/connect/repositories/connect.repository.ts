import type { Tx } from '../../../../shared/db/unit-of-work.js';
import type {
  CustomMedium,
  Interaction,
  NewInteraction,
  NewPerson,
  Person,
} from '../domain/types.js';

export type PersonPatch = Partial<
  Pick<Person, 'name' | 'group' | 'from' | 'metAt' | 'dob' | 'document' | 'askNext'>
>;

export interface PersonRepository {
  /** Sorted by name. */
  list(userId: string): Promise<Person[]>;
  findById(userId: string, id: string, tx?: Tx): Promise<Person | null>;
  countByIds(userId: string, ids: readonly string[], tx?: Tx): Promise<number>;
  create(person: NewPerson): Promise<Person>;
  update(userId: string, id: string, patch: PersonPatch): Promise<Person | null>;
  delete(userId: string, id: string, tx: Tx): Promise<boolean>;
}

export type InteractionPatch = Partial<
  Omit<NewInteraction, 'id' | 'userId' | 'source' | 'externalId'>
>;

export interface InteractionRepository {
  /** Which of `ids` are interactions of the user's. */
  idsAmong(userId: string, ids: readonly string[]): Promise<string[]>;
  findById(userId: string, id: string, tx?: Tx): Promise<Interaction | null>;
  /**
   * Without a range, everything. With one: timed interactions covering part of
   * [from, to) and all-day ones dated `fromDate`..`toDate`.
   */
  list(
    userId: string,
    filter: {
      personId?: string;
      range?: { from: Date; to: Date; fromDate: string; toDate: string };
    },
  ): Promise<Interaction[]>;
  create(interaction: NewInteraction, tx: Tx): Promise<Interaction>;
  update(userId: string, id: string, patch: InteractionPatch, tx: Tx): Promise<Interaction | null>;
  delete(userId: string, id: string): Promise<boolean>;
  /** Takes the person off every interaction, and deletes those that were only with them. */
  detachPerson(userId: string, personId: string, tx: Tx): Promise<void>;
}

export interface TemplateRepository {
  /** `null` if the user has never saved one. */
  get(userId: string): Promise<string | null>;
  set(userId: string, template: string): Promise<void>;
}

export interface MediumRepository {
  /** In the order they were added. */
  list(userId: string): Promise<CustomMedium[]>;
  exists(userId: string, id: string, tx?: Tx): Promise<boolean>;
  create(medium: CustomMedium): Promise<CustomMedium>;
  rename(userId: string, id: string, name: string): Promise<CustomMedium | null>;
}
