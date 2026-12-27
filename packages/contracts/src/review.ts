import { z } from 'zod';
import { DateStringSchema, IdSchema } from './common.js';

export const AimMarkSchema = z.enum(['done', 'partly', 'no']);
export type AimMark = z.infer<typeof AimMarkSchema>;

/** What one goal is meant to get this week. Sending neither words nor hours clears it. */
export const AimRequestSchema = z.strictObject({
  text: z
    .string()
    .trim()
    .max(200)
    .transform((v) => v || null)
    .nullable(),
  hours: z.number().positive().max(168).nullable(),
  mark: AimMarkSchema.nullable().default(null),
});
export type AimRequest = z.input<typeof AimRequestSchema>;

export const AimParamsSchema = z.object({ goalId: IdSchema, week: DateStringSchema });
export const WeekParamsSchema = z.object({ date: DateStringSchema });

export interface Aim {
  text: string | null;
  hours: number | null;
  mark: AimMark | null;
  /** Set in an earlier week and not changed since. */
  carried: boolean;
}

export interface GoalPace {
  goalId: string;
  name: string;
  parentGoalId: string | null;
  status: 'active' | 'paused' | 'achieved' | 'abandoned';
  /** Tracked on this goal and everything under it, in the week. */
  minutes: number;
  /** A typical week, or null until there are two earlier weeks to go by. */
  usualMinutes: number | null;
  /** What had typically been done by this point of the week. */
  usualByNowMinutes: number | null;
  aim: Aim | null;
  /** Weeks in a row, before this one, that fell short of the aimed hours. */
  shortWeeks: number;
}

export const PlanRequestSchema = z
  .strictObject({
    label: z.string().trim().min(1).max(200),
    taskId: IdSchema.nullable(),
    goalId: IdSchema.nullable(),
    /** `time`: at `minute` on `days`. `after`: when a timer on `afterCategoryId` stops. */
    trigger: z.enum(['time', 'after']),
    minute: z.int().min(0).max(1439).nullable(),
    /** 1 = Monday … 7 = Sunday */
    days: z.array(z.int().min(1).max(7)).max(7),
    afterCategoryId: IdSchema.nullable(),
    active: z.boolean(),
  })
  .refine((p) => p.trigger !== 'time' || (p.minute !== null && p.days.length > 0), {
    error: 'a time and at least one day are needed',
    path: ['minute'],
  })
  .refine((p) => p.trigger !== 'after' || p.afterCategoryId !== null, {
    error: 'say which category it follows',
    path: ['afterCategoryId'],
  });
export type PlanRequest = z.infer<typeof PlanRequestSchema>;
export type Plan = PlanRequest & { id: string };

export const DecisionActionSchema = z.enum([
  'lower_aim',
  'move',
  'pause',
  'keep',
  'drop',
  'split',
  'experiment',
]);

export const DecisionRequestSchema = z.strictObject({
  goalId: IdSchema.nullable(),
  action: DecisionActionSchema,
  text: z.string().trim().min(1).max(300),
  /** Makes it an experiment, to be looked at again on this day. */
  until: DateStringSchema.nullable(),
});
export type DecisionRequest = z.infer<typeof DecisionRequestSchema>;

export const VerdictRequestSchema = z.strictObject({ verdict: z.enum(['keep', 'undo']) });

export interface Decision extends DecisionRequest {
  id: string;
  date: string;
  verdict: 'keep' | 'undo' | null;
  /** Weekly time on the goal before the decision and since it. Null without a goal or data. */
  beforeMinutes: number | null;
  sinceMinutes: number | null;
}

export interface WeekReview {
  /** The Monday. */
  week: string;
  goals: GoalPace[];
  /** All tracked time in the week, on a goal or not. */
  totalMinutes: number;
  /** Time on any goal in a typical week. */
  usualMinutes: number | null;
  decisions: Decision[];
}
