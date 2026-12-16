import { z } from 'zod';
import { DateStringSchema, IdSchema, IsoDateTimeSchema } from '../common.js';

export const TaskKindSchema = z.enum(['one_off', 'recurring']);

export const TaskStatusSchema = z.enum([
  'not_started',
  'started',
  'paused',
  'completed',
  'cancelled',
]);

export const RecurrenceSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('daily') }),
  z.strictObject({
    type: z.literal('weekly'),
    /** 1 = Monday … 7 = Sunday */
    daysOfWeek: z
      .array(z.int().min(1).max(7))
      .min(1)
      .max(7)
      .refine((days) => new Set(days).size === days.length, { error: 'days must be unique' })
      .transform((days) => [...days].sort((a, b) => a - b)),
  }),
  z.strictObject({ type: z.literal('interval'), everyNDays: z.int().min(2).max(365) }),
]);

export const TaskResponseSchema = z.object({
  id: IdSchema,
  goalId: IdSchema,
  goalName: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  kind: TaskKindSchema,
  status: TaskStatusSchema,
  completedAt: IsoDateTimeSchema.nullable(),
  recurrence: RecurrenceSchema.nullable(),
  startsOn: DateStringSchema.nullable(),
  completionCount: z.number(),
  lastCompletedOn: DateStringSchema.nullable(),
  priority: z.number(),
  deadline: DateStringSchema.nullable(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  effectiveDeadline: DateStringSchema.nullable(),
  deadlineInheritedFrom: z.object({ id: IdSchema, name: z.string() }).nullable(),
  isOverdue: z.boolean(),
  isScheduledToday: z.boolean().nullable(),
  isDoneToday: z.boolean().nullable(),
});
export type TaskResponse = z.infer<typeof TaskResponseSchema>;
