import { z } from 'zod';
import {
  booleanQuery,
  DateStringSchema,
  IdSchema,
  IsoDateTimeSchema,
  PrioritySchema,
} from '../common.js';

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

const fields = {
  name: z.string().trim().min(1).max(200),
  description: z.string().max(5000).nullable(),
  priority: PrioritySchema,
  deadline: DateStringSchema.nullable(),
  status: TaskStatusSchema,
  goalId: IdSchema,
  kind: TaskKindSchema,
  recurrence: RecurrenceSchema.nullable(),
  startsOn: DateStringSchema.nullable(),
};

export const CreateTaskRequestSchema = z.union([
  z.strictObject({
    kind: z.literal('recurring'),
    name: fields.name,
    description: fields.description.optional(),
    priority: fields.priority.optional(),
    recurrence: RecurrenceSchema,
    startsOn: DateStringSchema.optional(),
  }),
  z.strictObject({
    kind: z.literal('one_off').default('one_off'),
    name: fields.name,
    description: fields.description.optional(),
    priority: fields.priority.optional(),
    deadline: fields.deadline.optional(),
  }),
]);
export type CreateTaskRequest = z.infer<typeof CreateTaskRequestSchema>;

export const ReplaceTaskRequestSchema = z.strictObject(fields);
export type ReplaceTaskRequest = z.infer<typeof ReplaceTaskRequestSchema>;

export const PatchTaskRequestSchema = z
  .strictObject(fields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' });
export type PatchTaskRequest = z.infer<typeof PatchTaskRequestSchema>;

export const BulkReassignRequestSchema = z.strictObject({
  taskIds: z
    .array(IdSchema)
    .min(1)
    .max(500)
    .refine((ids) => new Set(ids).size === ids.length, { error: 'ids must be unique' }),
  goalId: IdSchema,
});
export type BulkReassignRequest = z.infer<typeof BulkReassignRequestSchema>;

const filters = {
  kind: TaskKindSchema.optional(),
  status: TaskStatusSchema.optional(),
  /** Effective deadline on or before this date. */
  dueBefore: DateStringSchema.optional(),
  overdue: booleanQuery.optional(),
};

export const GoalTasksQuerySchema = z.strictObject({
  scope: z.enum(['direct', 'subtree']).default('direct'),
  ...filters,
});
export type GoalTasksQuery = z.infer<typeof GoalTasksQuerySchema>;

export const TaskSearchQuerySchema = z.strictObject({
  ...filters,
  /** `true` leaves out completed and cancelled tasks. */
  open: booleanQuery.optional(),
  /** Recurring tasks that are scheduled on this date. */
  scheduledOn: DateStringSchema.optional(),
});
export type TaskSearchQuery = z.infer<typeof TaskSearchQuerySchema>;

export const TaskIdParamsSchema = z.object({ taskId: IdSchema });
export const GoalTasksParamsSchema = z.object({ goalId: IdSchema });
