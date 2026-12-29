import {
  ConnectStatsQuerySchema,
  CreateInteractionRequestSchema,
  CreatePersonRequestSchema,
  InteractionIdParamsSchema,
  InteractionListQuerySchema,
  MediumIdParamsSchema,
  MediumRequestSchema,
  PatchInteractionRequestSchema,
  PatchPersonRequestSchema,
  PersonIdParamsSchema,
  PersonTemplateSchema,
  type PersonResponse,
} from '@lesfric/contracts';
import { Router } from 'express';
import { requireCtx } from '../../../../shared/http/request-context.js';
import { parseBody, parseParams, parseQuery } from '../../../../shared/http/validate.js';
import type { InteractionService } from '../services/interaction.service.js';
import type { MediumService } from '../services/medium.service.js';
import type { PeopleService, PersonView } from '../services/people.service.js';
import type { ConnectStatsService } from '../services/stats.service.js';

function personResponse(p: PersonView): PersonResponse {
  return {
    id: p.id,
    name: p.name,
    group: p.group,
    from: p.from,
    metAt: p.metAt,
    dob: p.dob,
    document: p.document,
    askNext: p.askNext,
    lastSeen: p.lastSeen,
    totalMinutes: p.totalMinutes,
    recentMinutes: p.recentMinutes,
    interactionCount: p.interactionCount,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export function createConnectRouter(
  people: PeopleService,
  interactions: InteractionService,
  stats: ConnectStatsService,
  mediums: MediumService,
): Router {
  const router = Router();

  router.get('/people', async (req, res) => {
    res.json((await people.list(requireCtx(req))).map(personResponse));
  });
  router.post('/people', async (req, res) => {
    const body = parseBody(CreatePersonRequestSchema, req);
    res.status(201).json(personResponse(await people.create(requireCtx(req), body)));
  });
  router.get('/people/:id', async (req, res) => {
    const { id } = parseParams(PersonIdParamsSchema, req);
    res.json(personResponse(await people.get(requireCtx(req), id)));
  });
  router.patch('/people/:id', async (req, res) => {
    const { id } = parseParams(PersonIdParamsSchema, req);
    const body = parseBody(PatchPersonRequestSchema, req);
    res.json(personResponse(await people.patch(requireCtx(req), id, body)));
  });
  router.delete('/people/:id', async (req, res) => {
    await people.delete(requireCtx(req), parseParams(PersonIdParamsSchema, req).id);
    res.status(204).end();
  });

  router.get('/person-template', async (req, res) => {
    res.json({ template: await people.template(requireCtx(req)) });
  });
  router.put('/person-template', async (req, res) => {
    const { template } = parseBody(PersonTemplateSchema, req);
    await people.setTemplate(requireCtx(req), template);
    res.json({ template });
  });

  router.get('/mediums', async (req, res) => {
    res.json(await mediums.list(requireCtx(req)));
  });
  router.post('/mediums', async (req, res) => {
    const { name } = parseBody(MediumRequestSchema, req);
    res.status(201).json(await mediums.create(requireCtx(req), name));
  });
  router.patch('/mediums/:id', async (req, res) => {
    const { id } = parseParams(MediumIdParamsSchema, req);
    const { name } = parseBody(MediumRequestSchema, req);
    res.json(await mediums.rename(requireCtx(req), id, name));
  });

  router.get('/interactions', async (req, res) => {
    res.json(await interactions.feed(requireCtx(req), parseQuery(InteractionListQuerySchema, req)));
  });
  router.post('/interactions', async (req, res) => {
    const body = parseBody(CreateInteractionRequestSchema, req);
    res.status(201).json(await interactions.create(requireCtx(req), body));
  });
  router.patch('/interactions/:id', async (req, res) => {
    const { id } = parseParams(InteractionIdParamsSchema, req);
    const body = parseBody(PatchInteractionRequestSchema, req);
    res.json(await interactions.patch(requireCtx(req), id, body));
  });
  router.delete('/interactions/:id', async (req, res) => {
    await interactions.delete(requireCtx(req), parseParams(InteractionIdParamsSchema, req).id);
    res.status(204).end();
  });

  router.get('/stats', async (req, res) => {
    res.json(await stats.compute(requireCtx(req), parseQuery(ConnectStatsQuerySchema, req)));
  });

  return router;
}
