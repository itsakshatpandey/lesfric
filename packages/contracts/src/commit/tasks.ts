import { z } from 'zod';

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
