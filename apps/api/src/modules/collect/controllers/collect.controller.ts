import {
  CollectActivitySchema,
  CollectAllowSchema,
  CollectStartSchema,
  CollectStopSchema,
  CollectApproveSchema,
  CollectDayQuerySchema,
  CollectDiscardSchema,
  CollectFocusSchema,
  CollectInteractionSchema,
  CollectRuleInputSchema,
  CollectSettingsSchema,
  CollectUploadSchema,
  IdSchema,
} from '@lesfric/contracts';
import { Router } from 'express';
import { z } from 'zod';
import { requireCtx } from '../../../shared/http/request-context.js';
import { parseBody, parseParams, parseQuery } from '../../../shared/http/validate.js';
import type { CollectService } from '../services/collect.service.js';

const IdParams = z.object({ id: IdSchema });

export function createCollectRouter(collect: CollectService): Router {
  const router = Router();
  router.post('/events', async (req, res) => {
    await collect.upload(requireCtx(req), parseBody(CollectUploadSchema, req));
    res.status(204).end();
  });
  router.get('/day', async (req, res) => {
    res.json(await collect.day(requireCtx(req), parseQuery(CollectDayQuerySchema, req).date));
  });
  router.get('/live', async (req, res) => {
    res.json(await collect.live(requireCtx(req)));
  });
  router.post('/approve', async (req, res) => {
    await collect.approve(requireCtx(req), parseBody(CollectApproveSchema, req));
    res.status(204).end();
  });
  router.post('/discard', async (req, res) => {
    await collect.discard(requireCtx(req), parseBody(CollectDiscardSchema, req));
    res.status(204).end();
  });
  router.post('/interaction', async (req, res) => {
    await collect.interaction(requireCtx(req), parseBody(CollectInteractionSchema, req));
    res.status(204).end();
  });
  router.post('/focus', async (req, res) => {
    await collect.applyFocus(requireCtx(req), parseBody(CollectFocusSchema, req));
    res.status(204).end();
  });
  router.put('/activity', async (req, res) => {
    await collect.setActivity(requireCtx(req), parseBody(CollectActivitySchema, req));
    res.status(204).end();
  });
  router.delete('/activity/:id', async (req, res) => {
    await collect.deleteActivity(requireCtx(req), parseParams(IdParams, req).id);
    res.status(204).end();
  });
  router.put('/start', async (req, res) => {
    await collect.start(requireCtx(req), parseBody(CollectStartSchema, req));
    res.status(204).end();
  });
  router.post('/stop', async (req, res) => {
    await collect.stop(requireCtx(req), parseBody(CollectStopSchema, req));
    res.status(204).end();
  });
  router.put('/allow', async (req, res) => {
    await collect.allow(requireCtx(req), parseBody(CollectAllowSchema, req));
    res.status(204).end();
  });
  router.delete('/discarded/:id', async (req, res) => {
    await collect.restore(requireCtx(req), parseParams(IdParams, req).id);
    res.status(204).end();
  });
  router.get('/rules', async (req, res) => {
    res.json(await collect.rules(requireCtx(req)));
  });
  router.put('/rules', async (req, res) => {
    res.json(await collect.saveRule(requireCtx(req), parseBody(CollectRuleInputSchema, req)));
  });
  router.delete('/rules/:id', async (req, res) => {
    await collect.deleteRule(requireCtx(req), parseParams(IdParams, req).id);
    res.status(204).end();
  });
  router.get('/apps', async (req, res) => {
    res.json(await collect.apps(requireCtx(req)));
  });
  router.get('/settings', async (req, res) => {
    res.json(await collect.settings(requireCtx(req)));
  });
  router.put('/settings', async (req, res) => {
    await collect.saveSettings(requireCtx(req), parseBody(CollectSettingsSchema, req));
    res.status(204).end();
  });
  return router;
}
