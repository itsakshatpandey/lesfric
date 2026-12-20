import { z } from 'zod';
import {
  booleanQuery,
  DateStringSchema,
  IdSchema,
  IsoDateTimeSchema,
  PrioritySchema,
} from '../common.js';
import { TaskResponseSchema, type TaskResponse } from './tasks.js';

export const GoalStatusSchema = z.enum(['active', 'paused', 'achieved', 'abandoned']);
export const AutoPauseModeSchema = z.enum(['inherit', 'on', 'off']);
export const DeleteStrategySchema = z.enum(['cascade', 'reparent', 'promote']);
export const OnDeadlineConflictSchema = z.enum(['reject', 'clamp']);

const fields = {
  name: z.string().trim().min(1).max(200),
  description: z.string().max(5000).nullable(),
  priority: PrioritySchema,
  isRoot: z.boolean(),
  /** Pinned to the "Focus now" view. */
  isFocused: z.boolean(),
  parentGoalId: IdSchema.nullable(),
  /** A Chronicle category. It is shared by the goal's whole subtree. */
  categoryId: IdSchema.nullable(),
  deadline: DateStringSchema.nullable(),
  status: GoalStatusSchema,
  autoPauseMode: AutoPauseModeSchema,
  autoPauseAfterDays: z.int().min(1).max(365).nullable(),
};

/** `on` needs a number of days, and `inherit`/`off` must not have one. */
function checkAutoPause(
  v: { autoPauseMode?: string | undefined; autoPauseAfterDays?: number | null | undefined },
  ctx: z.RefinementCtx,
) {
  if (v.autoPauseMode === 'on' && v.autoPauseAfterDays == null) {
    ctx.addIssue({
      code: 'custom',
      path: ['autoPauseAfterDays'],
      message: 'required when autoPauseMode is "on"',
    });
  }
  if (v.autoPauseMode !== undefined && v.autoPauseMode !== 'on' && v.autoPauseAfterDays != null) {
    ctx.addIssue({
      code: 'custom',
      path: ['autoPauseAfterDays'],
      message: 'only allowed when autoPauseMode is "on"',
    });
  }
}

export const CreateGoalRequestSchema = z
  .strictObject(fields)
  .partial()
  .required({ name: true })
  .superRefine((v, ctx) => {
    checkAutoPause({ ...v, autoPauseMode: v.autoPauseMode ?? 'inherit' }, ctx);
  });
export type CreateGoalRequest = z.infer<typeof CreateGoalRequestSchema>;

export const ReplaceGoalRequestSchema = z
  .strictObject({
    ...fields,
    categoryId: fields.categoryId.optional(),
    isFocused: fields.isFocused.optional(),
  })
  .superRefine(checkAutoPause);
export type ReplaceGoalRequest = z.infer<typeof ReplaceGoalRequestSchema>;

export const PatchGoalRequestSchema = z
  .strictObject(fields)
  .partial()
  .superRefine((v, ctx) => {
    if (Object.keys(v).length === 0) {
      ctx.addIssue({ code: 'custom', message: 'at least one field is required' });
    }
    checkAutoPause(v, ctx);
  });
export type PatchGoalRequest = z.infer<typeof PatchGoalRequestSchema>;

export const GoalListQuerySchema = z.strictObject({
  isRoot: booleanQuery.optional(),
  /** `null` selects top-level goals. */
  parentGoalId: z.union([z.literal('null').transform(() => null), IdSchema]).optional(),
  status: GoalStatusSchema.optional(),
});
export type GoalListQuery = z.infer<typeof GoalListQuerySchema>;

/** No default on purpose: the client has to say what happens to the children. */
export const DeleteGoalQuerySchema = z.strictObject({ strategy: DeleteStrategySchema });

export type DeleteStrategy = z.infer<typeof DeleteStrategySchema>;

export const DeadlineConflictQuerySchema = z.strictObject({
  onDeadlineConflict: OnDeadlineConflictSchema.default('reject'),
});
export type OnDeadlineConflict = z.infer<typeof OnDeadlineConflictSchema>;

export const GoalIdParamsSchema = z.object({ id: IdSchema });

export const EffectiveAutoPauseSchema = z.object({
  enabled: z.boolean(),
  afterDays: z.number().nullable(),
  inheritedFrom: z.object({ id: IdSchema, name: z.string() }).nullable(),
});

export const GoalResponseSchema = z.object({
  id: IdSchema,
  ...fields,
  name: z.string(),
  statusChangedAt: IsoDateTimeSchema,
  statusChangedBy: z.enum(['user', 'system']),
  lastActivityAt: IsoDateTimeSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  effectiveDeadline: DateStringSchema.nullable(),
  deadlineInheritedFrom: z.object({ id: IdSchema, name: z.string() }).nullable(),
  isOverdue: z.boolean(),
  effectiveAutoPause: EffectiveAutoPauseSchema,
  path: z.array(z.object({ id: IdSchema, name: z.string() })).optional(),
});
export type GoalResponse = z.infer<typeof GoalResponseSchema>;

export const GoalTreeQuerySchema = z.strictObject({
  /** How many levels below the requested goal to include. Omit for all of them. */
  depth: z.coerce.number().int().min(0).optional(),
  include: z
    .string()
    .transform((v) => v.split(','))
    .pipe(z.array(z.enum(['tasks'])))
    .optional(),
});

export type GoalTreeNodeResponse = Omit<GoalResponse, 'path'> & {
  children: GoalTreeNodeResponse[];
  hasMoreChildren: boolean;
  tasks?: TaskResponse[] | undefined;
};

export const GoalTreeNodeSchema: z.ZodType<GoalTreeNodeResponse> = z.lazy(() =>
  GoalResponseSchema.omit({ path: true }).extend({
    children: z.array(GoalTreeNodeSchema),
    hasMoreChildren: z.boolean(),
    tasks: z.array(TaskResponseSchema).optional(),
  }),
);
