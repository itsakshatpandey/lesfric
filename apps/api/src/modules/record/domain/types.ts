export interface Block {
  id: string;
  type: string;
  props?: Record<string, unknown> | undefined;
  content?: unknown;
  children?: Block[] | undefined;
}

export interface Note {
  id: string;
  userId: string;
  parentNoteId: string | null;
  isFolder: boolean;
  goalIds: string[];
  /** Null follows the note above; a top note with null is revised. */
  revise: boolean | null;
  title: string;
  blocks: Block[];
  order: number;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

export type NoteHead = Omit<Note, 'blocks'>;

export interface NoteVersion {
  id: string;
  userId: string;
  noteId: string;
  revision: number;
  title: string;
  blocks: Block[];
  createdAt: Date;
}

export interface Asset {
  id: string;
  userId: string;
  noteId: string;
  mimeType: string;
  size: number;
}

export type CardType = 'recall' | 'why' | 'scenario' | 'compare' | 'cloze' | 'mcq' | 'order';

/** A question as the chat wrote it. */
export interface CardDraft {
  type: CardType;
  question: string;
  answer: string;
  /** For `mcq` the choices, the right one first. For `order` the steps in their order. */
  options: string[];
  /** The heading it is about. */
  section: string | null;
}

export interface Card extends CardDraft {
  id: string;
  userId: string;
  noteId: string;
  blockId: string | null;
  due: Date;
  /** The scheduler's own record. Null until first answered. */
  memory: CardMemory | null;
  introducedAt: Date | null;
  createdAt: Date;
}

export interface CardMemory {
  due: Date;
  stability: number;
  difficulty: number;
  elapsed_days?: number | undefined;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  /** New, learning, review or relearning, as the scheduler numbers them. */
  state: number;
  last_review?: Date | undefined;
}

export interface Change {
  id: string;
  type: 'new' | 'add' | 'correct' | 'cards';
  title: string;
  noteId: string | null;
  parentNoteId: string | null;
  parentChangeId: string | null;
  blockId: string | null;
  sectionTitle: string | null;
  oldText: string | null;
  blocks: Block[];
  cards: CardDraft[];
}

export interface Job {
  id: string;
  userId: string;
  title: string;
  targetNoteId: string | null;
  prompt: string;
  /** The notes and blocks the prompt numbered N1… and B1…, to read the reply's references. */
  noteIds: string[];
  blockIds: string[];
  status: 'awaiting_reply' | 'review' | 'applied';
  changes: Change[];
  createdAt: Date;
}
