import {
  CreateEntryRequestSchema,
  EntryIdParamsSchema,
  EntryListQuerySchema,
  PatchEntryRequestSchema,
  SplitEntryRequestSchema,
  StartTimerRequestSchema,
  StopTimerRequestSchema,
} from '@lesfric/contracts';
import type { Request, Response } from 'express';
import { requireCtx } from '../../../../shared/http/request-context.js';
import { parseBody, parseParams, parseQuery } from '../../../../shared/http/validate.js';
import type { EntryService } from '../services/entry.service.js';
import { toEntryResponse } from './presenters.js';

export class EntryController {
  constructor(private readonly entries: EntryService) {}

  list = async (req: Request, res: Response) => {
    const views = await this.entries.list(requireCtx(req), parseQuery(EntryListQuerySchema, req));
    res.json(views.map(toEntryResponse));
  };

  create = async (req: Request, res: Response) => {
    const view = await this.entries.create(
      requireCtx(req),
      parseBody(CreateEntryRequestSchema, req),
    );
    res.status(201).json(toEntryResponse(view));
  };

  patch = async (req: Request, res: Response) => {
    const view = await this.entries.patch(
      requireCtx(req),
      parseParams(EntryIdParamsSchema, req).id,
      parseBody(PatchEntryRequestSchema, req),
    );
    res.json(toEntryResponse(view));
  };

  split = async (req: Request, res: Response) => {
    const views = await this.entries.split(
      requireCtx(req),
      parseParams(EntryIdParamsSchema, req).id,
      parseBody(SplitEntryRequestSchema, req),
    );
    res.status(201).json(views.map(toEntryResponse));
  };

  remove = async (req: Request, res: Response) => {
    await this.entries.delete(requireCtx(req), parseParams(EntryIdParamsSchema, req).id);
    res.status(204).end();
  };

  timer = async (req: Request, res: Response) => {
    const view = await this.entries.timer(requireCtx(req));
    res.json({ entry: view && toEntryResponse(view) });
  };

  start = async (req: Request, res: Response) => {
    const view = await this.entries.start(requireCtx(req), parseBody(StartTimerRequestSchema, req));
    res.status(201).json(toEntryResponse(view));
  };

  stop = async (req: Request, res: Response) => {
    const view = await this.entries.stop(requireCtx(req), parseBody(StopTimerRequestSchema, req));
    res.json(toEntryResponse(view));
  };

  discard = async (req: Request, res: Response) => {
    await this.entries.discard(requireCtx(req));
    res.status(204).end();
  };
}
