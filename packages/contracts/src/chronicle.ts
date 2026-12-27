import { z } from 'zod';
import { DateStringSchema, IdSchema, IsoDateTimeSchema } from './common.js';
import { TaskStatusSchema } from './commit/tasks.js';
import { interactionDetails, MediumSchema, PersonIdsSchema } from './people-links.js';

// Categories

export const CategoryColorSchema = z.enum([
  'slate',
  'blue',
  'teal',
  'green',
  'amber',
  'orange',
  'rose',
  'violet',
]);
export type CategoryColor = z.infer<typeof CategoryColorSchema>;

const CategoryNameSchema = z.string().trim().min(1).max(60);

export const CreateCategoryRequestSchema = z.strictObject({
  name: CategoryNameSchema,
  color: CategoryColorSchema,
  /** Add each finished time entry to this category's journal page for its day. */
  autoJournal: z.boolean().optional(),
  /** Rest or fun: left out of focus figures. */
  leisure: z.boolean().optional(),
});
export type CreateCategoryRequest = z.infer<typeof CreateCategoryRequestSchema>;

export const PatchCategoryRequestSchema = z
  .strictObject({
    name: CategoryNameSchema,
    color: CategoryColorSchema,
    archived: z.boolean(),
    autoJournal: z.boolean(),
    leisure: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' });
export type PatchCategoryRequest = z.infer<typeof PatchCategoryRequestSchema>;

export const CategoryResponseSchema = z.object({
  id: IdSchema,
  name: z.string(),
  color: CategoryColorSchema,
  archived: z.boolean(),
  autoJournal: z.boolean(),
  leisure: z.boolean(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type CategoryResponse = z.infer<typeof CategoryResponseSchema>;

export const CategoryIdParamsSchema = z.object({ id: IdSchema });

// Time entries

const text = {
  title: z
    .string()
    .trim()
    .max(300)
    .transform((v) => v || null)
    .nullable(),
  description: z.string().max(5000).nullable(),
  /** 0 to 100: the share of the entry not lost to distractions. `null` if it wasn't measured. */
  focus: z.int().min(0).max(100).nullable(),
  /** An entry with people on it is also an interaction with them. */
  personIds: PersonIdsSchema,
  ...interactionDetails,
};

const links = {
  taskId: IdSchema.nullable(),
  /** Only used while no task is linked: an entry on a task has its goal's category. */
  categoryId: IdSchema.nullable(),
  /** Creates a task, under a goal or on its own, and links the entry to it in one step. */
  newTask: z.strictObject({
    name: z.string().trim().min(1).max(200),
    /** Left out or `null` for a task that isn't under any goal. */
    goalId: IdSchema.nullable().optional(),
  }),
  /** Marks the linked task as done in the same transaction. */
  completeTask: z.boolean(),
};

const oneTaskSource = (v: { taskId?: string | null | undefined; newTask?: unknown }) =>
  !(v.taskId != null && v.newTask !== undefined);
const oneTaskSourceError = { error: 'send either taskId or newTask, not both', path: ['newTask'] };

export const CreateEntryRequestSchema = z
  .strictObject({ start: IsoDateTimeSchema, end: IsoDateTimeSchema, ...text, ...links })
  .partial()
  .required({ start: true, end: true })
  .refine(oneTaskSource, oneTaskSourceError);
export type CreateEntryRequest = z.infer<typeof CreateEntryRequestSchema>;

export const PatchEntryRequestSchema = z
  .strictObject({ start: IsoDateTimeSchema, end: IsoDateTimeSchema, ...text, ...links })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' })
  .refine(oneTaskSource, oneTaskSourceError);
export type PatchEntryRequest = z.infer<typeof PatchEntryRequestSchema>;

/** Cuts an entry in two at `at`, which has to fall inside it. */
export const SplitEntryRequestSchema = z.strictObject({ at: IsoDateTimeSchema });
export type SplitEntryRequest = z.infer<typeof SplitEntryRequestSchema>;

export const StartTimerRequestSchema = z
  .strictObject({
    ...text,
    taskId: links.taskId,
    categoryId: links.categoryId,
    newTask: links.newTask,
  })
  .partial()
  .refine(oneTaskSource, oneTaskSourceError);
export type StartTimerRequest = z.infer<typeof StartTimerRequestSchema>;

export const StopTimerRequestSchema = z
  .strictObject({
    /** When the work really ended. Defaults to now. */
    at: IsoDateTimeSchema,
    ...text,
    ...links,
  })
  .partial()
  .refine(oneTaskSource, oneTaskSourceError);
export type StopTimerRequest = z.infer<typeof StopTimerRequestSchema>;

export const EntryResponseSchema = z.object({
  id: IdSchema,
  title: z.string().nullable(),
  description: z.string().nullable(),
  focus: z.number().nullable(),
  personIds: z.array(IdSchema),
  medium: MediumSchema.nullable(),
  initiatedBy: z.array(z.string()),
  topic: z.string().nullable(),
  reason: z.string().nullable(),
  start: IsoDateTimeSchema,
  /** `null` while the timer is running. */
  end: IsoDateTimeSchema.nullable(),
  task: z
    .object({
      id: IdSchema,
      name: z.string(),
      goalId: IdSchema.nullable(),
      goalName: z.string(),
      /** The category the task brings, from its goal or its own. */
      categoryId: IdSchema.nullable(),
      status: TaskStatusSchema,
    })
    .nullable(),
  /** The category that applies: the goal's when a task is linked, the entry's own otherwise. */
  categoryId: IdSchema.nullable(),
  source: z.enum(['manual', 'timer', 'toggl', 'auto']),
  /** True if another entry covers some of the same time. */
  overlaps: z.boolean(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type EntryResponse = z.infer<typeof EntryResponseSchema>;

export const TimerResponseSchema = z.object({ entry: EntryResponseSchema.nullable() });
export type TimerResponse = z.infer<typeof TimerResponseSchema>;

const MAX_RANGE_DAYS = 366;

export const EntryListQuerySchema = z
  .strictObject({ from: DateStringSchema, to: DateStringSchema })
  .refine((q) => q.to >= q.from, { error: '`to` must not be before `from`', path: ['to'] })
  .refine((q) => (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000 < MAX_RANGE_DAYS, {
    error: `the range can span at most ${String(MAX_RANGE_DAYS)} days`,
    path: ['to'],
  });
export type EntryListQuery = z.infer<typeof EntryListQuerySchema>;

export const EntryIdParamsSchema = z.object({ id: IdSchema });

// Overlaps

export const ResolveOverlapsResponseSchema = z.object({
  /** Pass to `POST /overlap-undos/:id` within an hour. `null` if nothing overlapped. */
  undoId: IdSchema.nullable(),
  trimmed: z.number(),
  split: z.number(),
  deleted: z.number(),
});
export type ResolveOverlapsResponse = z.infer<typeof ResolveOverlapsResponseSchema>;

// Statistics

export const StatsQuerySchema = z.strictObject({
  range: z.enum(['week', 'month', 'year']).default('month'),
});
export type StatsQuery = z.infer<typeof StatsQuerySchema>;

/** All the time ever tracked on each task that has any. */
export const TaskTotalsResponseSchema = z.array(
  z.object({ taskId: IdSchema, minutes: z.number() }),
);
export type TaskTotalsResponse = z.infer<typeof TaskTotalsResponseSchema>;

export const GoalStatsResponseSchema = z.object({
  totalMinutes: z.number(),
  series: z.array(
    z.object({ label: z.string(), minutes: z.number(), focus: z.number().nullable() }),
  ),
  /** Over the time whose focus was measured. `null` if none was. */
  focus: z.number().nullable(),
  distractedMinutes: z.number(),
  measuredMinutes: z.number(),
  breakdown: z.array(z.object({ id: IdSchema, name: z.string(), minutes: z.number() })),
});
export type GoalStatsResponse = z.infer<typeof GoalStatsResponseSchema>;
