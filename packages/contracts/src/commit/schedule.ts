import { z } from 'zod';
import { DateStringSchema, IdSchema, IsoDateTimeSchema } from '../common.js';
import { TaskKindSchema, TaskStatusSchema } from './tasks.js';

/** Minutes after local midnight. */
const StartMinuteSchema = z.int().min(0).max(1439);
const EndMinuteSchema = z.int().min(1).max(1440);

const ScheduledTaskInfoSchema = z.object({
  id: IdSchema,
  name: z.string(),
  kind: TaskKindSchema,
  status: TaskStatusSchema,
  goalId: IdSchema.nullable(),
  /** Empty for a task without a goal. */
  goalName: z.string(),
  /** The category a task without a goal chose for itself. Null under a goal, which has its own. */
  categoryId: IdSchema.nullable(),
});

export const ScheduledTaskResponseSchema = z.object({
  id: IdSchema,
  date: DateStringSchema,
  /** Minutes after local midnight. `start` and `end` are both null for an all-day item. */
  start: z.number().nullable(),
  end: z.number().nullable(),
  source: z.enum(['app', 'google']),
  task: ScheduledTaskInfoSchema,
  /** The task is completed, or for a recurring task, done on this date. */
  done: z.boolean(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type ScheduledTaskResponse = z.infer<typeof ScheduledTaskResponseSchema>;

export const CalendarResponseSchema = z.object({
  scheduled: z.array(ScheduledTaskResponseSchema),
  /** Open one-off tasks whose own deadline is in the range. */
  deadlines: z.array(z.object({ date: DateStringSchema, task: ScheduledTaskInfoSchema })),
  /** The days in the range on which running recurring tasks repeat. */
  recurring: z.array(
    z.object({ date: DateStringSchema, done: z.boolean(), task: ScheduledTaskInfoSchema }),
  ),
});
export type CalendarResponse = z.infer<typeof CalendarResponseSchema>;

const times = {
  start: StartMinuteSchema.nullable(),
  end: EndMinuteSchema.nullable(),
};

export const CreateScheduledTaskRequestSchema = z.strictObject({
  taskId: IdSchema,
  date: DateStringSchema,
  start: times.start.default(null),
  end: times.end.default(null),
});
export type CreateScheduledTaskRequest = z.input<typeof CreateScheduledTaskRequestSchema>;

export const PatchScheduledTaskRequestSchema = z
  .strictObject({ date: DateStringSchema, ...times })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' });
export type PatchScheduledTaskRequest = z.infer<typeof PatchScheduledTaskRequestSchema>;

export const ScheduleQuerySchema = z
  .strictObject({ from: DateStringSchema, to: DateStringSchema })
  .refine((q) => q.from <= q.to, { error: 'from must not be after to', path: ['from'] })
  .refine((q) => Date.parse(q.to) - Date.parse(q.from) <= 100 * 86_400_000, {
    error: 'the range can be at most 100 days',
    path: ['to'],
  });
export type ScheduleQuery = z.infer<typeof ScheduleQuerySchema>;

export const ScheduleIdParamsSchema = z.object({ id: IdSchema });
