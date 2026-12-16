import {
  CompletionListQuerySchema,
  CompletionParamsSchema,
  CreateCompletionRequestSchema,
  TaskIdParamsSchema,
} from '@lesfric/contracts';
import type { Request, Response } from 'express';
import { requireCtx } from '../../../../shared/http/request-context.js';
import { parseBody, parseParams, parseQuery } from '../../../../shared/http/validate.js';
import type { CompletionService } from '../services/completion.service.js';
import { toCompletionResponse } from './presenters.js';

export class CompletionController {
  constructor(private readonly completions: CompletionService) {}

  list = async (req: Request, res: Response) => {
    const history = await this.completions.list(
      requireCtx(req),
      parseParams(TaskIdParamsSchema, req).taskId,
      parseQuery(CompletionListQuerySchema, req),
    );
    res.json({ ...history, completions: history.completions.map(toCompletionResponse) });
  };

  create = async (req: Request, res: Response) => {
    const completion = await this.completions.create(
      requireCtx(req),
      parseParams(TaskIdParamsSchema, req).taskId,
      parseBody(CreateCompletionRequestSchema, req),
    );
    res.status(201).json(toCompletionResponse(completion));
  };

  remove = async (req: Request, res: Response) => {
    const { taskId, date } = parseParams(CompletionParamsSchema, req);
    await this.completions.delete(requireCtx(req), taskId, date);
    res.status(204).end();
  };
}
