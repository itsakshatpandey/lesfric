import { z } from 'zod';
import { DateStringSchema, IdSchema, IsoDateTimeSchema } from '../common.js';

export const CreateCompletionRequestSchema = z.strictObject({
  /** Defaults to today in the user's timezone. */
  date: DateStringSchema.optional(),
  note: z.string().max(2000).nullable().optional(),
});
export type CreateCompletionRequest = z.infer<typeof CreateCompletionRequestSchema>;

const MAX_RANGE_DAYS = 366;

export const CompletionListQuerySchema = z
  .strictObject({ from: DateStringSchema, to: DateStringSchema })
  .refine((q) => q.to >= q.from, { error: '`to` must not be before `from`', path: ['to'] })
  .refine((q) => (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000 < MAX_RANGE_DAYS, {
    error: `the range can span at most ${String(MAX_RANGE_DAYS)} days`,
    path: ['to'],
  });
export type CompletionListQuery = z.infer<typeof CompletionListQuerySchema>;

export const CompletionResponseSchema = z.object({
  taskId: IdSchema,
  date: DateStringSchema,
  note: z.string().nullable(),
  createdAt: IsoDateTimeSchema,
});
export type CompletionResponse = z.infer<typeof CompletionResponseSchema>;

export const CompletionListResponseSchema = z.object({
  completions: z.array(CompletionResponseSchema),
  scheduledDates: z.array(DateStringSchema),
  missedDates: z.array(DateStringSchema),
});
export type CompletionListResponse = z.infer<typeof CompletionListResponseSchema>;

export const CompletionParamsSchema = z.object({ taskId: IdSchema, date: DateStringSchema });
