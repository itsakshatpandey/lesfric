import {
  CaptureIdParamsSchema as Id,
  CaptureListQuerySchema as Query,
  CreateFeelingRequestSchema,
  CreateFeelingTypeRequestSchema,
  CreateThoughtRequestSchema,
  PatchFeelingRequestSchema,
  PatchFeelingTypeRequestSchema,
  PatchThoughtRequestSchema,
  type FeelingResponse,
  type FeelingTypeResponse,
  type ThoughtResponse,
} from '@lesfric/contracts';
import { Router, type Request, type Response } from 'express';
import { requireCtx } from '../../../../shared/http/request-context.js';
import { parseBody, parseParams, parseQuery } from '../../../../shared/http/validate.js';
import type { Feeling, FeelingType, Thought } from '../domain/types.js';
import type { CaptureService } from '../services/capture.service.js';

const stamps = (r: { createdAt: Date; updatedAt: Date }) => ({
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

const typeResponse = (t: FeelingType): FeelingTypeResponse => ({
  id: t.id,
  name: t.name,
  color: t.color,
  tone: t.tone,
  ...stamps(t),
});

const feelingResponse = (f: Feeling): FeelingResponse => ({
  id: f.id,
  feelingTypeId: f.feelingTypeId,
  note: f.note,
  outcome: f.outcome,
  at: f.at.toISOString(),
  personIds: f.personIds,
  moment: f.moment,
  eventIds: f.eventIds,
  interactionIds: f.interactionIds,
  untimed: f.untimed,
  ...stamps(f),
});

const thoughtResponse = (t: Thought): ThoughtResponse => ({
  id: t.id,
  text: t.text,
  at: t.at.toISOString(),
  personIds: t.personIds,
  moment: t.moment,
  eventIds: t.eventIds,
  interactionIds: t.interactionIds,
  actionable: t.actionable,
  doneAt: t.doneAt?.toISOString() ?? null,
  taskId: t.taskId,
  ...stamps(t),
});

export function createCaptureRouter(service: CaptureService): Router {
  const router = Router();
  const id = (req: Request) => parseParams(Id, req).id;
  const noContent = (res: Response) => res.status(204).end();

  router.get('/feeling-types', async (req, res) => {
    res.json((await service.listTypes(requireCtx(req))).map(typeResponse));
  });
  router.post('/feeling-types', async (req, res) => {
    const body = parseBody(CreateFeelingTypeRequestSchema, req);
    res.status(201).json(typeResponse(await service.createType(requireCtx(req), body)));
  });
  router.patch('/feeling-types/:id', async (req, res) => {
    const body = parseBody(PatchFeelingTypeRequestSchema, req);
    res.json(typeResponse(await service.patchType(requireCtx(req), id(req), body)));
  });
  router.delete('/feeling-types/:id', async (req, res) => {
    await service.deleteType(requireCtx(req), id(req));
    noContent(res);
  });

  router.get('/feelings', async (req, res) => {
    const query = parseQuery(Query, req);
    res.json((await service.listFeelings(requireCtx(req), query)).map(feelingResponse));
  });
  router.post('/feelings', async (req, res) => {
    const body = parseBody(CreateFeelingRequestSchema, req);
    res.status(201).json(feelingResponse(await service.createFeeling(requireCtx(req), body)));
  });
  router.patch('/feelings/:id', async (req, res) => {
    const body = parseBody(PatchFeelingRequestSchema, req);
    res.json(feelingResponse(await service.patchFeeling(requireCtx(req), id(req), body)));
  });
  router.delete('/feelings/:id', async (req, res) => {
    await service.deleteFeeling(requireCtx(req), id(req));
    noContent(res);
  });

  router.get('/thoughts', async (req, res) => {
    const query = parseQuery(Query, req);
    res.json((await service.listThoughts(requireCtx(req), query)).map(thoughtResponse));
  });
  router.post('/thoughts', async (req, res) => {
    const body = parseBody(CreateThoughtRequestSchema, req);
    res.status(201).json(thoughtResponse(await service.createThought(requireCtx(req), body)));
  });
  router.patch('/thoughts/:id', async (req, res) => {
    const body = parseBody(PatchThoughtRequestSchema, req);
    res.json(thoughtResponse(await service.patchThought(requireCtx(req), id(req), body)));
  });
  router.delete('/thoughts/:id', async (req, res) => {
    await service.deleteThought(requireCtx(req), id(req));
    noContent(res);
  });

  return router;
}
