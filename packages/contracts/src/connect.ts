import { z } from 'zod';
import { CategoryColorSchema, StatsQuerySchema } from './chronicle.js';
import { DateStringSchema, IdSchema, IsoDateTimeSchema } from './common.js';
import { interactionDetails, MediumSchema, PersonIdsSchema } from './people-links.js';

// People

const short = z
  .string()
  .trim()
  .max(200)
  .transform((v) => v || null)
  .nullable();

const personFields = {
  name: z.string().trim().min(1).max(120),
  group: short,
  from: short,
  metAt: short,
  dob: DateStringSchema.nullable(),
  /** Free-form markdown about the person. */
  document: z.string().max(50_000),
  /** Things to bring up with them next time. */
  askNext: z.array(z.string().trim().min(1).max(300)).max(100),
};

export const CreatePersonRequestSchema = z
  .strictObject(personFields)
  .partial()
  .required({ name: true });
export type CreatePersonRequest = z.infer<typeof CreatePersonRequestSchema>;

export const PatchPersonRequestSchema = z
  .strictObject(personFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' });
export type PatchPersonRequest = z.infer<typeof PatchPersonRequestSchema>;

export const PersonResponseSchema = z.object({
  id: IdSchema,
  name: z.string(),
  group: z.string().nullable(),
  from: z.string().nullable(),
  metAt: z.string().nullable(),
  dob: DateStringSchema.nullable(),
  document: z.string(),
  askNext: z.array(z.string()),
  /** The local date of the latest interaction with them. */
  lastSeen: DateStringSchema.nullable(),
  totalMinutes: z.number(),
  /** Time together in the last 30 days. */
  recentMinutes: z.number(),
  interactionCount: z.number(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type PersonResponse = z.infer<typeof PersonResponseSchema>;

export const PersonIdParamsSchema = z.object({ id: IdSchema });

// The template new people's documents start from

export const PersonTemplateSchema = z.strictObject({ template: z.string().max(50_000) });
export type PersonTemplate = z.infer<typeof PersonTemplateSchema>;

// Interactions

const interactionFields = {
  personIds: PersonIdsSchema.min(1, { error: 'choose at least one person' }),
  /** The local day of an interaction that has no times. */
  date: DateStringSchema.nullable(),
  start: IsoDateTimeSchema.nullable(),
  end: IsoDateTimeSchema.nullable(),
  summary: z.string().max(5000).nullable(),
  ...interactionDetails,
  /** The time entry this happened during. */
  timeEntryId: IdSchema.nullable(),
  /** Creates a time entry with this title for the interaction's times, and links the two. */
  newTimeEntry: z.strictObject({ title: z.string().trim().min(1).max(300) }),
};

export const CreateInteractionRequestSchema = z
  .strictObject(interactionFields)
  .partial()
  .required({ personIds: true });
export type CreateInteractionRequest = z.infer<typeof CreateInteractionRequestSchema>;

export const PatchInteractionRequestSchema = z
  .strictObject(interactionFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' });
export type PatchInteractionRequest = z.infer<typeof PatchInteractionRequestSchema>;

/** One row of the feed: either a standalone interaction or a time entry with people on it. */
export const InteractionResponseSchema = z.object({
  kind: z.enum(['interaction', 'entry']),
  id: IdSchema,
  personIds: z.array(IdSchema),
  date: DateStringSchema.nullable(),
  start: IsoDateTimeSchema.nullable(),
  /** `null` for an all-day interaction and for a running timer. */
  end: IsoDateTimeSchema.nullable(),
  summary: z.string().nullable(),
  medium: MediumSchema.nullable(),
  initiatedBy: z.array(z.string()),
  topic: z.string().nullable(),
  reason: z.string().nullable(),
  /** For an interaction, the entry it is linked to. For an entry, the entry itself. */
  timeEntry: z.object({ id: IdSchema, label: z.string() }).nullable(),
});
export type InteractionResponse = z.infer<typeof InteractionResponseSchema>;

export const InteractionListQuerySchema = z
  .strictObject({
    from: DateStringSchema.optional(),
    to: DateStringSchema.optional(),
    personId: IdSchema.optional(),
  })
  .refine((q) => (q.from === undefined) === (q.to === undefined), {
    error: 'send both `from` and `to`, or neither',
    path: ['to'],
  })
  .refine((q) => q.from !== undefined || q.personId !== undefined, {
    error: 'send a date range or a personId',
    path: ['from'],
  })
  .refine((q) => !q.from || !q.to || q.to >= q.from, {
    error: '`to` must not be before `from`',
    path: ['to'],
  });
export type InteractionListQuery = z.infer<typeof InteractionListQuerySchema>;

export const InteractionIdParamsSchema = z.object({ id: IdSchema });

// Statistics

const personRef = { id: IdSchema, name: z.string() };

export const ConnectStatsQuerySchema = StatsQuerySchema.extend({
  /** `new` leaves out what was imported: December 2026 onwards. */
  range: z.enum(['week', 'month', 'year', 'all', 'new']).default('week'),
});
export type ConnectStatsQuery = z.infer<typeof ConnectStatsQuerySchema>;

export const ConnectStatsResponseSchema = z.object({
  /** Who got the time, with the same-length period before for comparison. */
  people: z.array(
    z.object({
      ...personRef,
      minutes: z.number(),
      previousMinutes: z.number(),
      interactions: z.number(),
    }),
  ),
  mood: z.object({
    /** Average tone (-4..4) of every feeling in the range. */
    baseline: z.number().nullable(),
    /** How many feelings a person needs before they are ranked. */
    minSamples: z.number(),
    people: z.array(z.object({ ...personRef, average: z.number(), samples: z.number() })),
  }),
  drifting: z.array(z.object({ ...personRef, usualGapDays: z.number(), daysSince: z.number() })),
  /** The same, judged only on December 2026 onwards. */
  driftingRecent: z.array(
    z.object({ ...personRef, usualGapDays: z.number(), daysSince: z.number() }),
  ),
  onYourMind: z.array(
    z.object({ ...personRef, thoughts: z.number(), feelings: z.number(), minutes: z.number() }),
  ),
  together: z.object({
    trackedMinutes: z.number(),
    togetherMinutes: z.number(),
    moodWithPeople: z.object({ average: z.number().nullable(), days: z.number() }),
    moodAlone: z.object({ average: z.number().nullable(), days: z.number() }),
  }),
  whoForWhat: z.object({
    categories: z.array(
      z.object({
        id: IdSchema.nullable(),
        name: z.string(),
        color: CategoryColorSchema.nullable(),
      }),
    ),
    people: z.array(
      z.object({
        ...personRef,
        /** Minutes per category, in the order of `categories`. */
        minutes: z.array(z.number()),
      }),
    ),
  }),
});
export type ConnectStatsResponse = z.infer<typeof ConnectStatsResponseSchema>;
