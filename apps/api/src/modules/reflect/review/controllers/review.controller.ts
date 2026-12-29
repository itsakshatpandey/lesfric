import {
  IdSchema,
  PlanRequestSchema,
  TargetParamsSchema,
  TargetRequestSchema,
  WeekParamsSchema,
  WrittenParamsSchema,
  WrittenRequestSchema,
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
  router.put('/targets/:id/:week', async (req, res) => {
    const { id, week } = parseParams(TargetParamsSchema, req);
    await review.setTarget(requireCtx(req), id, week, parseBody(TargetRequestSchema, req));
    res.status(204).end();
  });
  router.delete('/targets/:id/:week', async (req, res) => {
    const { id, week } = parseParams(TargetParamsSchema, req);
    await review.removeTarget(requireCtx(req), id, week);
    res.status(204).end();
  });
  router.put('/written/:id/:week', async (req, res) => {
    const { id, week } = parseParams(WrittenParamsSchema, req);
    await review.write(requireCtx(req), id, week, parseBody(WrittenRequestSchema, req).text);
    res.status(204).end();
  });
  router.post('/offers/:id/:week/dismiss', async (req, res) => {
    const { id, week } = parseParams(TargetParamsSchema, req);
    await review.dismissOffer(requireCtx(req), id, week);
    res.status(204).end();
  });
  router.post('/week/:date/done', async (req, res) => {
    const { date } = parseParams(WeekParamsSchema, req);
    await review.finishReview(requireCtx(req), date);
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
  return router;
}
