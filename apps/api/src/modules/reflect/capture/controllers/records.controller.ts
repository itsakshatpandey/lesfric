import {
  CaptureIdParamsSchema as Id,
  CreateEventRequestSchema,
  CreateProgressRequestSchema,
  EventListQuerySchema,
  JournalListQuerySchema,
  JournalParamsSchema,
  PatchEventRequestSchema,
  PatchProgressRequestSchema,
  PlanListQuerySchema,
  PlanParamsSchema,
  ProgressListQuerySchema,
  WriteDayTextRequestSchema,
  type EventResponse,
  type JournalResponse,
  type PlanResponse,
  type ProgressResponse,
} from '@lesfric/contracts';
import { Router, type Request } from 'express';
import { requireCtx } from '../../../../shared/http/request-context.js';
import { parseBody, parseParams, parseQuery } from '../../../../shared/http/validate.js';
import type { CaptureEvent, Journal, Plan, Progress } from '../domain/types.js';
import type { RecordsService } from '../services/records.service.js';

const stamps = (r: { createdAt: Date; updatedAt: Date }) => ({
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

const eventResponse = (e: CaptureEvent): EventResponse => ({
  id: e.id,
  description: e.description,
  at: e.at.toISOString(),
  ...stamps(e),
});

const journalResponse = (j: Journal, body: string): JournalResponse => ({
  id: j.id,
  categoryId: j.categoryId,
  date: j.date,
  text: j.text,
  body,
  ...stamps(j),
});

const planResponse = (p: Plan): PlanResponse => ({
  id: p.id,
  date: p.date,
  text: p.text,
  ...stamps(p),
});

const progressResponse = (p: Progress): ProgressResponse => ({
  id: p.id,
  date: p.date,
  text: p.text,
  goalIds: p.goalIds,
  ...stamps(p),
});

export function createRecordsRouter(service: RecordsService): Router {
  const router = Router();
  const id = (req: Request) => parseParams(Id, req).id;

  router.get('/events', async (req, res) => {
    const query = parseQuery(EventListQuerySchema, req);
    res.json((await service.listEvents(requireCtx(req), query)).map(eventResponse));
  });
  router.get('/events/:id', async (req, res) => {
    res.json(eventResponse(await service.getEvent(requireCtx(req), id(req))));
  });
  router.post('/events', async (req, res) => {
    const body = parseBody(CreateEventRequestSchema, req);
    res.status(201).json(eventResponse(await service.createEvent(requireCtx(req), body)));
  });
  router.patch('/events/:id', async (req, res) => {
    const body = parseBody(PatchEventRequestSchema, req);
    res.json(eventResponse(await service.patchEvent(requireCtx(req), id(req), body)));
  });
  router.delete('/events/:id', async (req, res) => {
    await service.deleteEvent(requireCtx(req), id(req));
    res.status(204).end();
  });

  router.get('/journals', async (req, res) => {
    const query = parseQuery(JournalListQuerySchema, req);
    const ctx = requireCtx(req);
    const pages = await service.listJournals(ctx, query);
    const bodies = await service.readJournals(ctx, pages);
    res.json(pages.map((page, i) => journalResponse(page, bodies[i] ?? page.text)));
  });
  router.put('/journals/:categoryId/:date', async (req, res) => {
    const { categoryId, date } = parseParams(JournalParamsSchema, req);
    const { text } = parseBody(WriteDayTextRequestSchema, req);
    const ctx = requireCtx(req);
    const page = await service.putJournal(ctx, categoryId, date, text);
    res.json(journalResponse(page, (await service.readJournals(ctx, [page]))[0] ?? page.text));
  });
  router.delete('/journals/:categoryId/:date', async (req, res) => {
    const { categoryId, date } = parseParams(JournalParamsSchema, req);
    await service.deleteJournal(requireCtx(req), categoryId, date);
    res.status(204).end();
  });

  router.get('/plans', async (req, res) => {
    const query = parseQuery(PlanListQuerySchema, req);
    res.json((await service.listPlans(requireCtx(req), query)).map(planResponse));
  });
  router.put('/plans/:date', async (req, res) => {
    const { date } = parseParams(PlanParamsSchema, req);
    const { text } = parseBody(WriteDayTextRequestSchema, req);
    res.json(planResponse(await service.putPlan(requireCtx(req), date, text)));
  });
  router.delete('/plans/:date', async (req, res) => {
    await service.deletePlan(requireCtx(req), parseParams(PlanParamsSchema, req).date);
    res.status(204).end();
  });

  router.get('/progress', async (req, res) => {
    const query = parseQuery(ProgressListQuerySchema, req);
    res.json((await service.listProgress(requireCtx(req), query)).map(progressResponse));
  });
  router.post('/progress', async (req, res) => {
    const body = parseBody(CreateProgressRequestSchema, req);
    res.status(201).json(progressResponse(await service.createProgress(requireCtx(req), body)));
  });
  router.patch('/progress/:id', async (req, res) => {
    const body = parseBody(PatchProgressRequestSchema, req);
    res.json(progressResponse(await service.patchProgress(requireCtx(req), id(req), body)));
  });
  router.delete('/progress/:id', async (req, res) => {
    await service.deleteProgress(requireCtx(req), id(req));
    res.status(204).end();
  });

  return router;
}
