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

export interface Change {
  id: string;
  type: 'new' | 'add' | 'correct';
  title: string;
  noteId: string | null;
  parentNoteId: string | null;
  parentChangeId: string | null;
  blockId: string | null;
  sectionTitle: string | null;
  oldText: string | null;
  blocks: Block[];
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
