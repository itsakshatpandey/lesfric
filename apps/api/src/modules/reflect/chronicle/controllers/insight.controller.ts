import { CategoryIdParamsSchema, StatsQuerySchema } from '@lesfric/contracts';
import type { Request, Response } from 'express';
import { requireCtx } from '../../../../shared/http/request-context.js';
import { parseParams, parseQuery } from '../../../../shared/http/validate.js';
import type { OverlapService } from '../services/overlap.service.js';
import type { StatsService } from '../services/stats.service.js';

const IdParams = CategoryIdParamsSchema;

/** Overlap handling and statistics: things computed across many entries. */
export class InsightController {
  constructor(
    private readonly overlaps: OverlapService,
    private readonly stats: StatsService,
  ) {}

  resolve = async (req: Request, res: Response) => {
    res.json(await this.overlaps.resolve(requireCtx(req), parseParams(IdParams, req).id));
  };

  undo = async (req: Request, res: Response) => {
    await this.overlaps.undo(requireCtx(req), parseParams(IdParams, req).id);
    res.status(204).end();
  };

  taskTotals = async (req: Request, res: Response) => {
    res.json(await this.stats.taskTotals(requireCtx(req)));
  };

  goalNotes = async (req: Request, res: Response) => {
    res.json(await this.stats.notesForGoal(requireCtx(req), parseParams(IdParams, req).id));
  };

  goalStats = async (req: Request, res: Response) => {
    res.json(
      await this.stats.forGoal(
        requireCtx(req),
        parseParams(IdParams, req).id,
        parseQuery(StatsQuerySchema, req),
      ),
    );
  };
}
