import {
  BulkReassignRequestSchema,
  CreateAnyTaskRequestSchema,
  CreateTaskRequestSchema,
  DeadlineConflictQuerySchema,
  GoalTasksParamsSchema,
  GoalTasksQuerySchema,
  PatchTaskRequestSchema,
  ReorderRequestSchema,
  ReplaceTaskRequestSchema,
  TaskIdParamsSchema,
  TaskSearchQuerySchema,
} from '@lesfric/contracts';
import type { Request, Response } from 'express';
import { requireCtx } from '../../../../shared/http/request-context.js';
import { parseBody, parseParams, parseQuery } from '../../../../shared/http/validate.js';
import type { TaskService } from '../services/task.service.js';
import { toGoalResponse, toTaskResponse } from './presenters.js';

export class TaskController {
  constructor(private readonly tasks: TaskService) {}

  listForGoal = async (req: Request, res: Response) => {
    const views = await this.tasks.listForGoal(
      requireCtx(req),
      parseParams(GoalTasksParamsSchema, req).goalId,
      parseQuery(GoalTasksQuerySchema, req),
    );
    res.json(views.map(toTaskResponse));
  };

  create = async (req: Request, res: Response) => {
    const view = await this.tasks.create(
      requireCtx(req),
      parseParams(GoalTasksParamsSchema, req).goalId,
      parseBody(CreateTaskRequestSchema, req),
    );
    res.status(201).location(`/api/v1/reflect/commit/tasks/${view.id}`).json(toTaskResponse(view));
  };

  createAny = async (req: Request, res: Response) => {
    const { goalId, ...input } = parseBody(CreateAnyTaskRequestSchema, req);
    const view = await this.tasks.create(requireCtx(req), goalId ?? null, input);
    res.status(201).location(`/api/v1/reflect/commit/tasks/${view.id}`).json(toTaskResponse(view));
  };

  reorder = async (req: Request, res: Response) => {
    await this.tasks.reorder(
      requireCtx(req),
      parseParams(GoalTasksParamsSchema, req).goalId,
      parseBody(ReorderRequestSchema, req),
    );
    res.status(204).end();
  };

  search = async (req: Request, res: Response) => {
    const views = await this.tasks.search(requireCtx(req), parseQuery(TaskSearchQuerySchema, req));
    res.json(views.map(toTaskResponse));
  };

  bulkReassign = async (req: Request, res: Response) => {
    const views = await this.tasks.bulkReassign(
      requireCtx(req),
      parseBody(BulkReassignRequestSchema, req),
      parseQuery(DeadlineConflictQuerySchema, req).onDeadlineConflict,
    );
    res.json(views.map(toTaskResponse));
  };

  get = async (req: Request, res: Response) => {
    const view = await this.tasks.get(requireCtx(req), parseParams(TaskIdParamsSchema, req).taskId);
    res.json(toTaskResponse(view));
  };

  replace = async (req: Request, res: Response) => {
    const view = await this.tasks.replace(
      requireCtx(req),
      parseParams(TaskIdParamsSchema, req).taskId,
      parseBody(ReplaceTaskRequestSchema, req),
      parseQuery(DeadlineConflictQuerySchema, req).onDeadlineConflict,
    );
    res.json(toTaskResponse(view));
  };

  patch = async (req: Request, res: Response) => {
    const view = await this.tasks.patch(
      requireCtx(req),
      parseParams(TaskIdParamsSchema, req).taskId,
      parseBody(PatchTaskRequestSchema, req),
      parseQuery(DeadlineConflictQuerySchema, req).onDeadlineConflict,
    );
    res.json(toTaskResponse(view));
  };

  convertToGoal = async (req: Request, res: Response) => {
    const view = await this.tasks.convertToGoal(
      requireCtx(req),
      parseParams(TaskIdParamsSchema, req).taskId,
    );
    res.status(201).location(`/api/v1/reflect/commit/goals/${view.id}`).json(toGoalResponse(view));
  };

  remove = async (req: Request, res: Response) => {
    await this.tasks.delete(requireCtx(req), parseParams(TaskIdParamsSchema, req).taskId);
    res.status(204).end();
  };
}
