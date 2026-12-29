import {
  AimParamsSchema,
  AimRequestSchema,
  DecisionRequestSchema,
  IdSchema,
  PlanRequestSchema,
  VerdictRequestSchema,
  WeekParamsSchema,
} from '@lesfric/contracts';
import { Router } from 'express';
import { z } from 'zod';
import { requireCtx } from '../../../../shared/http/request-context.js';
import { parseBody, parseParams } from '../../../../shared/http/validate.js';
import type { ReviewService } from '../services/review.service.js';

const IdParams = z.object({ id: IdSchema });

export function createReviewRouter(review: ReviewService): Router {
  const router = Router();
  router.get('/week/:date', async (req, res) => {
    const { date } = parseParams(WeekParamsSchema, req);
    res.json(await review.week(requireCtx(req), date));
  });
  router.put('/aims/:goalId/:week', async (req, res) => {
    const { goalId, week } = parseParams(AimParamsSchema, req);
    await review.setAim(requireCtx(req), goalId, week, parseBody(AimRequestSchema, req));
    res.status(204).end();
  });
  router.get('/plans', async (req, res) => {
    res.json(await review.plans(requireCtx(req)));
  });
  router.post('/plans', async (req, res) => {
    res.status(201).json(await review.addPlan(requireCtx(req), parseBody(PlanRequestSchema, req)));
  });
  router.put('/plans/:id', async (req, res) => {
    const { id } = parseParams(IdParams, req);
    res.json(await review.updatePlan(requireCtx(req), id, parseBody(PlanRequestSchema, req)));
  });
  router.delete('/plans/:id', async (req, res) => {
    await review.deletePlan(requireCtx(req), parseParams(IdParams, req).id);
    res.status(204).end();
  });
  router.post('/decisions', async (req, res) => {
    res
      .status(201)
      .json(await review.decide(requireCtx(req), parseBody(DecisionRequestSchema, req)));
  });
  router.patch('/decisions/:id', async (req, res) => {
    const { id } = parseParams(IdParams, req);
    await review.verdict(requireCtx(req), id, parseBody(VerdictRequestSchema, req).verdict);
    res.status(204).end();
  });
  router.delete('/decisions/:id', async (req, res) => {
    await review.deleteDecision(requireCtx(req), parseParams(IdParams, req).id);
    res.status(204).end();
  });
  return router;
}
