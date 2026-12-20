import { OnThisDayQuerySchema } from '@lesfric/contracts';
import { Router } from 'express';
import { requireCtx } from '../../../../shared/http/request-context.js';
import { parseQuery } from '../../../../shared/http/validate.js';
import type { LookBackService } from '../services/look-back.service.js';

export function createLookBackRouter(service: LookBackService): Router {
  const router = Router();
  router.get('/on-this-day', async (req, res) => {
    const { date } = parseQuery(OnThisDayQuerySchema, req);
    res.json(await service.onThisDay(requireCtx(req), date));
  });
  router.get('/worries', async (req, res) => {
    res.json(await service.worries(requireCtx(req)));
  });
  return router;
}
