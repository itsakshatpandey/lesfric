import { z } from 'zod';
import { DateStringSchema, IdSchema, IsoDateTimeSchema } from './common.js';
import { PersonIdsSchema } from './people-links.js';

/** Where in the day a thought or feeling belongs: its start, its end, or anywhere between. */
export const MomentSchema = z.enum(['start', 'day', 'end']);
export type Moment = z.infer<typeof MomentSchema>;

const EventIdsSchema = z
  .array(IdSchema)
  .max(100)
  .refine((ids) => new Set(ids).size === ids.length, { error: 'ids must be unique' });

/** Interactions a thought or feeling is about: standalone ones, or time entries with people. */
const InteractionIdsSchema = EventIdsSchema;

// The user's own list of feelings

const feelingTypeFields = {
  name: z.string().trim().min(1).max(60),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, { error: 'a colour like #7f9f74' })
    .transform((v) => v.toLowerCase()),
  /** From -2 (bad) to 2 (good). It is what mood statistics average. */
  tone: z.int().min(-2).max(2),
};

export const CreateFeelingTypeRequestSchema = z.strictObject(feelingTypeFields);
export type CreateFeelingTypeRequest = z.infer<typeof CreateFeelingTypeRequestSchema>;

export const PatchFeelingTypeRequestSchema = z
  .strictObject(feelingTypeFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' });
export type PatchFeelingTypeRequest = z.infer<typeof PatchFeelingTypeRequestSchema>;

export const FeelingTypeResponseSchema = z.object({
  id: IdSchema,
  name: z.string(),
  color: z.string(),
  tone: z.number(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type FeelingTypeResponse = z.infer<typeof FeelingTypeResponseSchema>;

// Feelings

const feelingFields = {
  feelingTypeId: IdSchema,
  note: z
    .string()
    .trim()
    .max(5000)
    .transform((v) => v || null)
    .nullable(),
  at: IsoDateTimeSchema,
  personIds: PersonIdsSchema,
  moment: MomentSchema,
  eventIds: EventIdsSchema,
  interactionIds: InteractionIdsSchema,
  /** Written later: how the thing the feeling was about turned out. */
  outcome: z
    .string()
    .trim()
    .max(5000)
    .transform((v) => v || null)
    .nullable(),
};

export const CreateFeelingRequestSchema = z
  .strictObject(feelingFields)
  .partial()
  .required({ feelingTypeId: true });
export type CreateFeelingRequest = z.infer<typeof CreateFeelingRequestSchema>;

export const PatchFeelingRequestSchema = z
  .strictObject(feelingFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' });
export type PatchFeelingRequest = z.infer<typeof PatchFeelingRequestSchema>;

export const FeelingResponseSchema = z.object({
  id: IdSchema,
  feelingTypeId: IdSchema,
  note: z.string().nullable(),
  outcome: z.string().nullable(),
  at: IsoDateTimeSchema,
  personIds: z.array(IdSchema),
  moment: MomentSchema,
  eventIds: z.array(IdSchema),
  interactionIds: z.array(IdSchema),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type FeelingResponse = z.infer<typeof FeelingResponseSchema>;

// Thoughts

const thoughtFields = {
  text: z.string().trim().min(1).max(10_000),
  at: IsoDateTimeSchema,
  personIds: PersonIdsSchema,
  moment: MomentSchema,
  eventIds: EventIdsSchema,
  interactionIds: InteractionIdsSchema,
};

export const CreateThoughtRequestSchema = z
  .strictObject(thoughtFields)
  .partial()
  .required({ text: true });
export type CreateThoughtRequest = z.infer<typeof CreateThoughtRequestSchema>;

export const PatchThoughtRequestSchema = z
  .strictObject(thoughtFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' });
export type PatchThoughtRequest = z.infer<typeof PatchThoughtRequestSchema>;

export const ThoughtResponseSchema = z.object({
  id: IdSchema,
  text: z.string(),
  at: IsoDateTimeSchema,
  personIds: z.array(IdSchema),
  moment: MomentSchema,
  eventIds: z.array(IdSchema),
  interactionIds: z.array(IdSchema),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type ThoughtResponse = z.infer<typeof ThoughtResponseSchema>;

// Listing thoughts and feelings

const MAX_RANGE_DAYS = 366;

const range = { from: DateStringSchema.optional(), to: DateStringSchema.optional() };
type Range = { from?: string | undefined; to?: string | undefined };
const bothEnds = (q: Range) => (q.from === undefined) === (q.to === undefined);
const bothEndsError = { error: 'send both `from` and `to`, or neither', path: ['to'] };
const ordered = (q: Range) =>
  !q.from ||
  !q.to ||
  (q.to >= q.from && (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000 < MAX_RANGE_DAYS);
const orderedError = {
  error: `\`to\` must not be before \`from\`, and the range can span at most ${String(MAX_RANGE_DAYS)} days`,
  path: ['to'],
};

export const CaptureListQuerySchema = z
  .strictObject({ personId: IdSchema.optional(), eventId: IdSchema.optional(), ...range })
  .refine(bothEnds, bothEndsError)
  .refine(ordered, orderedError);
export type CaptureListQuery = z.infer<typeof CaptureListQuerySchema>;

export const CaptureIdParamsSchema = z.object({ id: IdSchema });

// Events: notable moments

const eventFields = {
  description: z.string().trim().min(1).max(5000),
  at: IsoDateTimeSchema,
};

export const CreateEventRequestSchema = z
  .strictObject(eventFields)
  .partial()
  .required({ description: true });
export type CreateEventRequest = z.infer<typeof CreateEventRequestSchema>;

export const PatchEventRequestSchema = z
  .strictObject(eventFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' });
export type PatchEventRequest = z.infer<typeof PatchEventRequestSchema>;

export const EventResponseSchema = z.object({
  id: IdSchema,
  description: z.string(),
  at: IsoDateTimeSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type EventResponse = z.infer<typeof EventResponseSchema>;

export const EventListQuerySchema = z
  .strictObject(range)
  .refine(bothEnds, bothEndsError)
  .refine(ordered, orderedError);
export type EventListQuery = z.infer<typeof EventListQuerySchema>;

// Category journal: one page per category per day

const longText = z.string().trim().min(1).max(50_000);

export const WriteDayTextRequestSchema = z.strictObject({ text: longText });
export type WriteDayTextRequest = z.infer<typeof WriteDayTextRequestSchema>;

export const JournalResponseSchema = z.object({
  id: IdSchema,
  categoryId: IdSchema,
  date: DateStringSchema,
  /** What was written, with a `{{entry:id}}` line wherever a time entry belongs. */
  text: z.string(),
  /** The page as it reads: each of those lines filled in with the entry's details now. */
  body: z.string(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type JournalResponse = z.infer<typeof JournalResponseSchema>;

export const JournalListQuerySchema = z
  .strictObject({ categoryId: IdSchema.optional(), ...range })
  .refine(bothEnds, bothEndsError)
  .refine(ordered, orderedError);
export type JournalListQuery = z.infer<typeof JournalListQuerySchema>;

export const JournalParamsSchema = z.object({ categoryId: IdSchema, date: DateStringSchema });

// Plans: free text, one per day

export const PlanResponseSchema = z.object({
  id: IdSchema,
  date: DateStringSchema,
  text: z.string(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type PlanResponse = z.infer<typeof PlanResponseSchema>;

export const PlanListQuerySchema = z
  .strictObject(range)
  .refine(bothEnds, bothEndsError)
  .refine(ordered, orderedError);
export type PlanListQuery = z.infer<typeof PlanListQuerySchema>;

export const PlanParamsSchema = z.object({ date: DateStringSchema });

// Progress

const progressFields = {
  date: DateStringSchema,
  text: z.string().trim().min(1).max(10_000),
  goalIds: z
    .array(IdSchema)
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, { error: 'ids must be unique' }),
};

export const CreateProgressRequestSchema = z
  .strictObject(progressFields)
  .partial()
  .required({ text: true });
export type CreateProgressRequest = z.infer<typeof CreateProgressRequestSchema>;

export const PatchProgressRequestSchema = z
  .strictObject(progressFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' });
export type PatchProgressRequest = z.infer<typeof PatchProgressRequestSchema>;

export const ProgressResponseSchema = z.object({
  id: IdSchema,
  date: DateStringSchema,
  text: z.string(),
  goalIds: z.array(IdSchema),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type ProgressResponse = z.infer<typeof ProgressResponseSchema>;

export const ProgressListQuerySchema = z
  .strictObject({ goalId: IdSchema.optional(), ...range })
  .refine(bothEnds, bothEndsError)
  .refine(ordered, orderedError);
export type ProgressListQuery = z.infer<typeof ProgressListQuerySchema>;

// Looking back, so that the day page doesn't have to fetch whole days or years to do it.
export const OnThisDayQuerySchema = z.strictObject({ date: DateStringSchema });
export type OnThisDayQuery = z.infer<typeof OnThisDayQuerySchema>;

/** What was recorded on this date some months earlier. */
export const OnThisDayResponseSchema = z.array(
  z.object({ months: z.number(), date: z.string(), lines: z.array(z.string()) }),
);
export type OnThisDayResponse = z.infer<typeof OnThisDayResponseSchema>;

/** Bad feelings at least 90 days old that nobody has written an ending for, newest first. */
export const WorriesResponseSchema = z.array(
  z.object({ id: IdSchema, at: z.string(), name: z.string(), note: z.string() }),
);
export type WorriesResponse = z.infer<typeof WorriesResponseSchema>;
