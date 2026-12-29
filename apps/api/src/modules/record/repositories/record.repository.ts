import type { Tx } from '../../../shared/db/unit-of-work.js';
import type { Asset, Card, Job, Note, NoteHead, NoteVersion } from '../domain/types.js';

export type NewNote = Omit<Note, 'createdAt' | 'updatedAt'>;
export type NewVersion = Omit<NoteVersion, 'createdAt'>;
export type NewJob = Omit<Job, 'createdAt'>;
export type NewCard = Omit<Card, 'createdAt'>;

export interface NoteRepository {
  listHeads(userId: string, tx?: Tx): Promise<NoteHead[]>;
  findById(userId: string, id: string, tx?: Tx): Promise<Note | null>;
  insert(note: NewNote, tx?: Tx): Promise<Note>;
  /** Writes only if the note is still at `revision`, and moves it on by one. Null otherwise. */
  updateContent(
    userId: string,
    id: string,
    revision: number,
    content: { title?: string | undefined; blocks?: Note['blocks'] | undefined },
    tx?: Tx,
  ): Promise<Note | null>;
  setParent(
    userId: string,
    ids: readonly string[],
    parentNoteId: string | null,
    tx?: Tx,
  ): Promise<void>;
  setGoals(userId: string, id: string, goalIds: readonly string[], tx?: Tx): Promise<void>;
  delete(userId: string, ids: readonly string[], tx?: Tx): Promise<void>;
  setRevise(userId: string, ids: readonly string[], revise: boolean | null, tx?: Tx): Promise<void>;

  /** Newest first. */
  listVersions(userId: string, noteId: string, tx?: Tx): Promise<NoteVersion[]>;
  addVersion(version: NewVersion, keep: number, tx?: Tx): Promise<void>;

  findAsset(userId: string, id: string): Promise<Asset | null>;
  insertAsset(asset: Asset): Promise<void>;
  /** Removes the records and returns the ids, for the files to be removed too. */
  deleteNoteExtras(userId: string, noteIds: readonly string[], tx?: Tx): Promise<string[]>;
}

export interface JobRepository {
  findById(userId: string, id: string): Promise<Job | null>;
  /** Newest first. */
  listOpen(userId: string): Promise<Job[]>;
  insert(job: NewJob): Promise<Job>;
  update(userId: string, id: string, patch: Partial<NewJob>, tx?: Tx): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
}

export interface CardRepository {
  list(userId: string): Promise<Card[]>;
  findById(userId: string, id: string): Promise<Card | null>;
  insert(cards: readonly NewCard[], tx?: Tx): Promise<void>;
  update(userId: string, id: string, patch: Partial<NewCard>): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
}
