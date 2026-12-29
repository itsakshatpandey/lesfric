import { z } from 'zod';
import { DateStringSchema, IdSchema } from './common.js';

/** `people` is the one target for time with anyone, under the id `people`. */
export const TargetKindSchema = z.enum(['goal', 'category', 'person', 'people']);
export type TargetKind = z.infer<typeof TargetKindSchema>;

export const TargetLineSchema = z.strictObject({
  text: z.string().trim().min(1).max(200),
  done: z.boolean().default(false),
});
export type TargetLine = z.output<typeof TargetLineSchema>;

/** What one pick is to get this week. A person has no time, only lines. */
export const TargetRequestSchema = z
  .strictObject({
    kind: TargetKindSchema,
    minutes: z.int().min(15).max(10_080).nullable().default(null),
    lines: z.array(TargetLineSchema).max(20).default([]),
    /** The week's main goal. Only one pick has it. */
    main: z.boolean().default(false),
  })
  .refine((t) => (t.kind === 'person') === (t.minutes === null), {
    error: 'everything but a person needs a time',
    path: ['minutes'],
  });
export type TargetRequest = z.input<typeof TargetRequestSchema>;

export const TargetParamsSchema = z.object({
  id: z.union([IdSchema, z.literal('people')]),
  week: DateStringSchema,
});
/** What is planned for a category this week, in words. An empty text takes it away. */
export const WrittenRequestSchema = z.strictObject({ text: z.string().trim().max(5000) });
export type WrittenRequest = z.infer<typeof WrittenRequestSchema>;
export const WrittenParamsSchema = z.object({ id: IdSchema, week: DateStringSchema });

export interface Written {
  categoryId: string;
  text: string;
}

export const WeekParamsSchema = z.object({ date: DateStringSchema });

export interface TargetChange {
  at: string;
  kind: 'added' | 'changed' | 'removed';
  fromMinutes: number | null;
  toMinutes: number | null;
  /** Focused time on it when the change was made. */
  doneMinutes: number;
}

export interface WeekTarget {
  kind: TargetKind;
  id: string;
  name: string;
  /** Zero for a person, and for a pick that was dropped during the week. */
  minutes: number;
  /** What was first set, which over- and undershooting are judged against. */
  firstMinutes: number;
  lines: TargetLine[];
  main: boolean;
  dropped: boolean;
  trackedMinutes: number;
  /** Tracked time times focus. Time with no focus measured counts in full. */
  focusedMinutes: number;
  /** Weeks in a row, before this one, that fell short of their target. */
  shortWeeks: number;
  changes: TargetChange[];
}

/** A goal or category that can be picked. */
export interface WeekChoice {
  id: string;
  name: string;
  /** Always null for a category. */
  parentId: string | null;
  categoryId: string | null;
  trackedMinutes: number;
  focusedMinutes: number;
  /** The focused minutes on each day, Monday first. */
  byDay: number[];
  /** A typical week, or null until there are two earlier weeks to go by. */
  usualMinutes: number | null;
  /** What the hours start at when it is picked. */
  suggestedMinutes: number;
  /** A goal above or below it is picked, so it can't be. */
  blockedBy: string | null;
  /** The open task last worked on under it, for starting a timer. */
  task: { id: string; name: string } | null;
}

export interface WeekPerson {
  id: string;
  name: string;
  /** Seen in the week, counting contact with no time of its own. */
  seen: boolean;
  /** The days of the week they were seen on: 1 on Monday to 7 on Sunday. */
  days: number[];
  /** Goals worked on with them in the week. */
  goalIds: string[];
  /** Time with them in the week. */
  minutes: number;
  /** Days seen in the twelve weeks up to now. */
  timesSeen: number;
  daysSince: number | null;
  /** The typical number of days between seeing them. */
  usualGapDays: number | null;
}

/** A reminder offered for something that has fallen behind. */
export interface Offer {
  kind: 'goal' | 'category' | 'person';
  id: string;
  name: string;
  targetMinutes: number;
  focusedMinutes: number;
  /** When work on it usually starts, in minutes after midnight. */
  usualMinute: number | null;
  /** The task a reminder would offer to start. */
  taskId: string | null;
  /** Tomorrow. */
  date: string;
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
    /** The last day it reminds on. Null goes on for good. */
    until: DateStringSchema.nullable().default(null),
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

export interface WeekReview {
  /** The Monday. */
  week: string;
  /** 1 on Monday to 7 on Sunday, and 7 for a week gone by. */
  day: number;
  targets: WeekTarget[];
  /**
   * Goal and category targets. Time past one target doesn't count for another, and a goal inside
   * a targeted category is part of the category's.
   */
  total: {
    targetMinutes: number;
    countedMinutes: number;
    trackedMinutes: number;
    /** Focused time on goals that no target covers. */
    unplannedMinutes: number;
  };
  /** Focused minutes on goals each day, Monday first, split by whether a target covers them. */
  days: { planned: number; unplanned: number }[];
  goals: WeekChoice[];
  categories: WeekChoice[];
  people: WeekPerson[];
  /** Time with anyone. */
  peopleTime: { minutes: number; usualMinutes: number | null };
  /** All tracked time in the week, on a goal or not. */
  totalMinutes: number;
  /** Time on any goal in a typical week. */
  usualMinutes: number | null;
  /** The part of a first target that is usually reached, in percent. */
  usualShare: number | null;
  /** Last week's picks that this week has nothing for yet. */
  previous: {
    kind: TargetKind;
    id: string;
    name: string;
    minutes: number | null;
    lines: TargetLine[];
  }[];
  /** The written plans of this week's categories, and those of the week before. */
  written: Written[];
  writtenBefore: Written[];
  offers: Offer[];
  /** The week before, and whether it is still waiting to be reviewed. */
  last: { week: string; pending: boolean };
}
