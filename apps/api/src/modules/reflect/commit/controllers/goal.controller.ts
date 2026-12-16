import {
  CreateGoalRequestSchema,
  DeadlineConflictQuerySchema,
  DeleteGoalQuerySchema,
  GoalIdParamsSchema,
  GoalListQuerySchema,
  PatchGoalRequestSchema,
  ReorderRequestSchema,
  ReplaceGoalRequestSchema,
} from '@lesfric/contracts';
import type { Request, Response } from 'express';
import { requireCtx } from '../../../../shared/http/request-context.js';
import { parseBody, parseParams, parseQuery } from '../../../../shared/http/validate.js';
import type { GoalService } from '../services/goal.service.js';
import { toGoalResponse } from './presenters.js';

export class GoalController {
  constructor(private readonly goals: GoalService) {}

  list = async (req: Request, res: Response) => {
    const views = await this.goals.list(requireCtx(req), parseQuery(GoalListQuerySchema, req));
    res.json(views.map(toGoalResponse));
  };

  create = async (req: Request, res: Response) => {
    const view = await this.goals.create(requireCtx(req), parseBody(CreateGoalRequestSchema, req));
    res.status(201).location(`/api/v1/reflect/commit/goals/${view.id}`).json(toGoalResponse(view));
  };

  reorder = async (req: Request, res: Response) => {
    await this.goals.reorder(requireCtx(req), parseBody(ReorderRequestSchema, req));
    res.status(204).end();
  };

  get = async (req: Request, res: Response) => {
    const view = await this.goals.get(requireCtx(req), parseParams(GoalIdParamsSchema, req).id);
    res.json(toGoalResponse(view));
  };

  replace = async (req: Request, res: Response) => {
    const view = await this.goals.replace(
      requireCtx(req),
      parseParams(GoalIdParamsSchema, req).id,
      parseBody(ReplaceGoalRequestSchema, req),
      parseQuery(DeadlineConflictQuerySchema, req).onDeadlineConflict,
    );
    res.json(toGoalResponse(view));
  };

  patch = async (req: Request, res: Response) => {
    const view = await this.goals.patch(
      requireCtx(req),
      parseParams(GoalIdParamsSchema, req).id,
      parseBody(PatchGoalRequestSchema, req),
      parseQuery(DeadlineConflictQuerySchema, req).onDeadlineConflict,
    );
    res.json(toGoalResponse(view));
  };

  remove = async (req: Request, res: Response) => {
    await this.goals.delete(
      requireCtx(req),
      parseParams(GoalIdParamsSchema, req).id,
      parseQuery(DeleteGoalQuerySchema, req).strategy,
    );
    res.status(204).end();
  };
}
