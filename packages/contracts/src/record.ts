import { z } from 'zod';
import { booleanQuery, IdSchema } from './common.js';

/** One block of a note, in the editor's own JSON shape. */
export interface NoteBlock {
  id: string;
  type: string;
  props?: Record<string, unknown> | undefined;
  content?: unknown;
  children?: NoteBlock[] | undefined;
}

export const NoteBlockSchema: z.ZodType<NoteBlock> = z.lazy(() =>
  z.object({
    id: z.string().min(1).max(100),
    type: z.string().min(1).max(50),
    props: z.record(z.string(), z.unknown()).optional(),
    content: z.unknown().optional(),
    children: z.array(NoteBlockSchema).max(2000).optional(),
  }),
);

const Title = z.string().trim().max(200);
const Blocks = z.array(NoteBlockSchema).max(5000);

export const NoteSummarySchema = z.object({
  id: IdSchema,
  parentNoteId: IdSchema.nullable(),
  /** A folder only holds other notes. It has no text of its own. */
  isFolder: z.boolean(),
  /** The goals this note is about, so each goal can show its notes. */
  goalIds: z.array(IdSchema),
  /** Null follows the note above; a top note with null is revised. */
  revise: z.boolean().nullable(),
  title: z.string(),
  order: z.number(),
  updatedAt: z.string(),
});
export type NoteSummary = z.infer<typeof NoteSummarySchema>;
export type NoteResponse = NoteSummary & { blocks: NoteBlock[]; revision: number };

export interface NoteVersionResponse {
  id: string;
  revision: number;
  title: string;
  blocks: NoteBlock[];
  savedAt: string;
}

export const NoteIdParamsSchema = z.object({ id: IdSchema });

export const CreateNoteRequestSchema = z.strictObject({
  title: Title.default(''),
  parentNoteId: IdSchema.nullable().default(null),
  isFolder: z.boolean().default(false),
});
export type CreateNoteRequest = z.input<typeof CreateNoteRequestSchema>;

export const PatchNoteRequestSchema = z.strictObject({
  /** The revision the change was made on. Needed for `title` and `blocks`. */
  revision: z.int().min(0).optional(),
  title: Title.optional(),
  blocks: Blocks.optional(),
  parentNoteId: IdSchema.nullable().optional(),
  goalIds: z.array(IdSchema).max(50).optional(),
  /** Whether this note and everything under it is asked about. */
  revise: z.boolean().optional(),
  /** Keep what is there now as a version, however recent the last one is. */
  keepVersion: z.boolean().optional(),
});
export type PatchNoteRequest = z.infer<typeof PatchNoteRequestSchema>;

export const DeleteNoteQuerySchema = z.object({ strategy: z.enum(['cascade', 'reparent']) });
export type NoteDeleteStrategy = z.infer<typeof DeleteNoteQuerySchema>['strategy'];

export const ExportNoteQuerySchema = z.object({ children: booleanQuery.default(false) });

export const CreateJobRequestSchema = z.strictObject({
  targetNoteId: IdSchema.nullable().default(null),
  instruction: z.string().trim().max(1000).nullable().default(null),
  /** The first words of the message to start from. Null: the whole chat. */
  startFrom: z.string().trim().max(300).nullable().default(null),
  /** A conversation to put in the prompt, when it isn't pasted into the chat that had it. */
  conversation: z.string().trim().max(100_000).nullable().default(null),
  /** Ask for questions on the target note, with nothing added to it. */
  cardsOnly: z.boolean().default(false),
});
export type CreateJobRequest = z.input<typeof CreateJobRequestSchema>;

export const JobReplyRequestSchema = z.strictObject({
  reply: z.string().trim().min(1).max(500_000),
});
export type JobReplyRequest = z.infer<typeof JobReplyRequestSchema>;

export type CardType = 'recall' | 'why' | 'scenario' | 'compare' | 'cloze' | 'mcq' | 'order';

export interface CardDraft {
  type: CardType;
  question: string;
  answer: string;
  /** For `mcq` the choices, the right one first. For `order` the steps in their order. */
  options: string[];
  section: string | null;
}

export const RatingSchema = z.enum(['again', 'hard', 'good']);
export type Rating = z.infer<typeof RatingSchema>;
export const ReviewCardRequestSchema = z.strictObject({ rating: RatingSchema });
export const PatchCardRequestSchema = z.strictObject({
  question: z.string().trim().min(1).max(2000).optional(),
  answer: z.string().trim().max(4000).optional(),
});
export type PatchCardRequest = z.infer<typeof PatchCardRequestSchema>;

export interface SessionCard {
  id: string;
  type: CardType;
  question: string;
  answer: string;
  options: string[];
  noteId: string;
  noteTitle: string;
  blockId: string | null;
  /** Days until it comes back, for each way of answering. */
  days: Record<Rating, number>;
}

export interface CardSessionResponse {
  cards: SessionCard[];
  /** Everything due now, which may be more than one session holds. */
  due: number;
}

export interface RevisionPage {
  noteId: string;
  title: string;
  blocks: NoteBlock[];
}

export interface NoteChange {
  id: string;
  type: 'new' | 'add' | 'correct' | 'cards';
  /** The new note's title, or the title of the note that changes. */
  title: string;
  noteId: string | null;
  /** For a new note: an existing parent, or another change that creates the parent. */
  parentNoteId: string | null;
  parentChangeId: string | null;
  /** For `add`, the heading to add under (null: at the end). For `correct`, the block. */
  blockId: string | null;
  sectionTitle: string | null;
  oldText: string | null;
  blocks: NoteBlock[];
  cards: CardDraft[];
}

export interface JobResponse {
  id: string;
  title: string;
  targetNoteId: string | null;
  status: 'awaiting_reply' | 'review' | 'applied';
  /** What to paste into the chat. */
  prompt: string;
  changes: NoteChange[];
  createdAt: string;
}

export const ApplyJobRequestSchema = z.strictObject({
  accept: z
    .array(
      z.strictObject({
        changeId: IdSchema,
        /** For a new note, where you want it instead of what was suggested. */
        parentNoteId: IdSchema.nullable().optional(),
        title: Title.optional(),
        /** Which of its questions to keep, by position. Left out: all. */
        cards: z.array(z.int().min(0)).max(200).optional(),
      }),
    )
    .max(200),
});
export type ApplyJobRequest = z.infer<typeof ApplyJobRequestSchema>;

export interface ApplyJobResponse {
  noteIds: string[];
  /** Corrections that no longer fit, because the text changed since. */
  skipped: number;
}

export interface AssetResponse {
  id: string;
}
