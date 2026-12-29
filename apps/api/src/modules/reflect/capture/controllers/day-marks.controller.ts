import {
  PlanListQuerySchema as RangeQuery,
  PlanParamsSchema as DayParams,
  WriteDayMarkRequestSchema,
  type DayMarkResponse,
} from '@lesfric/contracts';
import { Router } from 'express';
import { requireCtx } from '../../../../shared/http/request-context.js';
import { parseBody, parseParams, parseQuery } from '../../../../shared/http/validate.js';
import type { DayMark } from '../domain/types.js';
import type { DayMarksService } from '../services/day-marks.service.js';

const response = ({ date, title, rating, oldScale }: DayMark): DayMarkResponse => ({
  date,
  title,
  rating,
  oldScale,
});

export function createDayMarksRouter(service: DayMarksService): Router {
  const router = Router();
  router.get('/day-marks', async (req, res) => {
    const range = parseQuery(RangeQuery, req);
    res.json((await service.list(requireCtx(req), range)).map(response));
  });
  router.put('/day-marks/:date', async (req, res) => {
    const { date } = parseParams(DayParams, req);
    const body = parseBody(WriteDayMarkRequestSchema, req);
    res.json(response(await service.put(requireCtx(req), date, body)));
  });
  router.delete('/day-marks/:date', async (req, res) => {
    const { date } = parseParams(DayParams, req);
    await service.delete(requireCtx(req), date);
    res.status(204).end();
  });
  return router;
}
