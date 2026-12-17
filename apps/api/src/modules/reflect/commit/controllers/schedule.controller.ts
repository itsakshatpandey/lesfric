import {
  CreateScheduledTaskRequestSchema,
  PatchScheduledTaskRequestSchema,
  ScheduleIdParamsSchema,
  ScheduleQuerySchema,
  type ScheduledTaskResponse,
} from '@lesfric/contracts';
import type { Request, Response } from 'express';
import { requireCtx } from '../../../../shared/http/request-context.js';
import { parseBody, parseParams, parseQuery } from '../../../../shared/http/validate.js';
import type { ScheduledTaskView, ScheduleService } from '../services/schedule.service.js';

function toResponse(view: ScheduledTaskView): ScheduledTaskResponse {
  return {
    ...view,
    createdAt: view.createdAt.toISOString(),
    updatedAt: view.updatedAt.toISOString(),
  };
}

export class ScheduleController {
  constructor(private readonly schedule: ScheduleService) {}

  calendar = async (req: Request, res: Response) => {
    const view = await this.schedule.calendar(
      requireCtx(req),
      parseQuery(ScheduleQuerySchema, req),
    );
    res.json({ ...view, scheduled: view.scheduled.map(toResponse) });
  };

  create = async (req: Request, res: Response) => {
    const view = await this.schedule.create(
      requireCtx(req),
      parseBody(CreateScheduledTaskRequestSchema, req),
    );
    res.status(201).json(toResponse(view));
  };

  patch = async (req: Request, res: Response) => {
    const view = await this.schedule.patch(
      requireCtx(req),
      parseParams(ScheduleIdParamsSchema, req).id,
      parseBody(PatchScheduledTaskRequestSchema, req),
    );
    res.json(toResponse(view));
  };

  remove = async (req: Request, res: Response) => {
    await this.schedule.delete(requireCtx(req), parseParams(ScheduleIdParamsSchema, req).id);
    res.status(204).end();
  };
}
