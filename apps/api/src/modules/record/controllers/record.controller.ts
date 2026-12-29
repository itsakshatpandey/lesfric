import {
  ApplyJobRequestSchema,
  CreateJobRequestSchema,
  CreateNoteRequestSchema,
  DeleteNoteQuerySchema,
  ExportNoteQuerySchema,
  JobReplyRequestSchema,
  NoteIdParamsSchema,
  PatchNoteRequestSchema,
  PatchCardRequestSchema,
  ReviewCardRequestSchema,
  type JobResponse,
  type NoteResponse,
  type NoteSummary,
} from '@lesfric/contracts';
import express, { Router } from 'express';
import { ValidationError } from '../../../shared/errors/app-error.js';
import { requireCtx } from '../../../shared/http/request-context.js';
import { parseBody, parseParams, parseQuery } from '../../../shared/http/validate.js';
import type { Change, Job, Note, NoteHead } from '../domain/types.js';
import type { CardsService } from '../services/cards.service.js';
import type { JobsService } from '../services/jobs.service.js';
import type { NotesService } from '../services/notes.service.js';

const MAX_IMAGE = 10 * 1024 * 1024;

const summary = (n: NoteHead): NoteSummary => ({
  id: n.id,
  parentNoteId: n.parentNoteId,
  isFolder: n.isFolder,
  goalIds: n.goalIds,
  revise: n.revise,
  title: n.title,
  order: n.order,
  updatedAt: n.updatedAt.toISOString(),
});
const noteResponse = (n: Note): NoteResponse => ({
  ...summary(n),
  blocks: n.blocks,
  revision: n.revision,
});

export function createRecordRouter(
  notes: NotesService,
  jobs: JobsService,
  cards: CardsService,
): Router {
  const router = Router();
  const id = (req: express.Request) => parseParams(NoteIdParamsSchema, req).id;

  const jobResponse = (j: Job): JobResponse => ({
    id: j.id,
    title: j.title,
    targetNoteId: j.targetNoteId,
    status: j.status,
    prompt: j.prompt,
    // Replies read before there were questions have none.
    changes: j.changes.map((c) => ({ ...c, cards: (c as Partial<Change>).cards ?? [] })),
    createdAt: j.createdAt.toISOString(),
  });

  router.get('/notes', async (req, res) => {
    res.json((await notes.list(requireCtx(req))).map(summary));
  });
  router.post('/notes', async (req, res) => {
    const body = parseBody(CreateNoteRequestSchema, req);
    res.status(201).json(noteResponse(await notes.create(requireCtx(req), body)));
  });
  router.get('/notes/:id', async (req, res) => {
    res.json(noteResponse(await notes.get(requireCtx(req), id(req))));
  });
  router.patch('/notes/:id', async (req, res) => {
    const body = parseBody(PatchNoteRequestSchema, req);
    res.json(noteResponse(await notes.patch(requireCtx(req), id(req), body)));
  });
  router.delete('/notes/:id', async (req, res) => {
    const { strategy } = parseQuery(DeleteNoteQuerySchema, req);
    await notes.delete(requireCtx(req), id(req), strategy);
    res.status(204).end();
  });
  router.get('/notes/:id/versions', async (req, res) => {
    const versions = await notes.versions(requireCtx(req), id(req));
    res.json(
      versions.map((v) => ({
        id: v.id,
        revision: v.revision,
        title: v.title,
        blocks: v.blocks,
        savedAt: v.createdAt.toISOString(),
      })),
    );
  });
  router.get('/notes/:id/pdf', async (req, res) => {
    const { children } = parseQuery(ExportNoteQuerySchema, req);
    const pdf = await notes.exportPdf(requireCtx(req), id(req), children);
    const name = pdf.title.replace(/[^\w -]+/g, '').trim() || 'note';
    res.type('application/pdf').attachment(`${name}.pdf`).send(Buffer.from(pdf.bytes));
  });
  router.post(
    '/notes/:id/assets',
    express.raw({ type: 'image/*', limit: MAX_IMAGE }),
    async (req, res) => {
      const bytes: unknown = req.body;
      if (!Buffer.isBuffer(bytes)) throw new ValidationError('Send the image as the body');
      const asset = await notes.addImage(requireCtx(req), id(req), bytes);
      res.status(201).json({ id: asset.id });
    },
  );
  router.get('/assets/:id', async (req, res) => {
    const image = await notes.image(requireCtx(req), id(req));
    res
      .set('X-Content-Type-Options', 'nosniff')
      // A picture never changes under its id, so a browser need not ask for it twice.
      .set('Cache-Control', 'private, max-age=31536000, immutable')
      .type(image.mimeType)
      .send(Buffer.from(image.bytes));
  });

  router.get('/cards/session', async (req, res) => {
    res.json(await cards.session(requireCtx(req)));
  });
  router.post('/cards/:id/review', async (req, res) => {
    const { rating } = parseBody(ReviewCardRequestSchema, req);
    await cards.review(requireCtx(req), id(req), rating);
    res.status(204).end();
  });
  router.patch('/cards/:id', async (req, res) => {
    const body = parseBody(PatchCardRequestSchema, req);
    await cards.edit(requireCtx(req), id(req), body);
    res.status(204).end();
  });
  router.delete('/cards/:id', async (req, res) => {
    await cards.remove(requireCtx(req), id(req));
    res.status(204).end();
  });
  router.get('/notes/:id/revision', async (req, res) => {
    res.json(await cards.revision(requireCtx(req), id(req)));
  });

  router.get('/jobs', async (req, res) => {
    res.json((await jobs.list(requireCtx(req))).map(jobResponse));
  });
  router.post('/jobs', async (req, res) => {
    const body = parseBody(CreateJobRequestSchema, req);
    res.status(201).json(jobResponse(await jobs.create(requireCtx(req), body)));
  });
  router.get('/jobs/:id', async (req, res) => {
    res.json(jobResponse(await jobs.get(requireCtx(req), id(req))));
  });
  router.post('/jobs/:id/reply', async (req, res) => {
    const { reply } = parseBody(JobReplyRequestSchema, req);
    res.json(jobResponse(await jobs.reply(requireCtx(req), id(req), reply)));
  });
  router.post('/jobs/:id/apply', async (req, res) => {
    const body = parseBody(ApplyJobRequestSchema, req);
    res.json(await jobs.apply(requireCtx(req), id(req), body));
  });
  router.delete('/jobs/:id', async (req, res) => {
    await jobs.discard(requireCtx(req), id(req));
    res.status(204).end();
  });

  return router;
}
