import {
  IdSchema,
  ReachCompanyInputSchema,
  ReachCompanyPatchSchema,
  ReachJobInputSchema,
  ReachJobPatchSchema,
  ReachImportSchema,
  ReachMakeResumeSchema,
  ReachReplySchema,
  ReachProfileSchema,
  ReachResumePatchSchema,
  ReachSettingsSchema,
  ReachSkillMarkSchema,
  ReachSuggestionAnswerSchema,
} from '@lesfric/contracts';
import { Router } from 'express';
import { z } from 'zod';
import { requireCtx } from '../../../shared/http/request-context.js';
import { parseBody, parseParams } from '../../../shared/http/validate.js';
import type { CompaniesService } from '../services/companies.service.js';
import type { FinderService } from '../services/finder.service.js';
import type { JobsService } from '../services/jobs.service.js';
import type { MailService } from '../services/mail.service.js';
import type { ProfileService } from '../services/profile.service.js';
import type { ResumesService } from '../services/resumes.service.js';
import type { RunsService } from '../services/runs.service.js';
import type { ThinkerService } from '../services/thinker.service.js';
import type { UpgradeService } from '../services/upgrade.service.js';

const IdParams = z.object({ id: IdSchema });

export interface ReachServices {
  companies: CompaniesService;
  runs: RunsService;
  finder: FinderService;
  jobs: JobsService;
  resumes: ResumesService;
  profile: ProfileService;
  thinker: ThinkerService;
  mail: MailService;
  upgrade: UpgradeService;
}

/** As long as one request is allowed to spend reading feeds. */
const CHECK_MS = 200_000;

export function createReachRouter(services: ReachServices): Router {
  const { companies, runs, finder, jobs, resumes, profile, thinker, mail, upgrade } = services;
  const router = Router();
  router.post('/think', async (req, res) => {
    const ctx = requireCtx(req);
    await thinker.compare(ctx, { calls: 3 });
    res.json(await runs.state(ctx));
  });
  router.post('/jobs/:id/fit', async (req, res) => {
    const ctx = requireCtx(req);
    const { id } = parseParams(IdParams, req);
    await thinker.compare(ctx, { calls: 1, job: await jobs.find(ctx, id) });
    res.json(await jobs.get(ctx, id));
  });
  router.post('/jobs/:id/resume', async (req, res) => {
    const ctx = requireCtx(req);
    const { id } = parseParams(IdParams, req);
    await resumes.make(ctx, await jobs.find(ctx, id), parseBody(ReachMakeResumeSchema, req));
    res.json(await jobs.get(ctx, id));
  });
  router.get('/jobs/:id/resume/prompt', async (req, res) => {
    const ctx = requireCtx(req);
    res.json(await resumes.prompt(ctx, await jobs.find(ctx, parseParams(IdParams, req).id)));
  });
  router.get('/compare/prompt', async (req, res) => {
    res.json(await thinker.comparePrompt(requireCtx(req)));
  });
  router.get('/jobs/:id/fit/prompt', async (req, res) => {
    const ctx = requireCtx(req);
    const job = await jobs.find(ctx, parseParams(IdParams, req).id);
    res.json(await thinker.comparePrompt(ctx, job));
  });
  router.post('/compare/reply', async (req, res) => {
    const { reply } = parseBody(ReachReplySchema, req);
    res.json({ done: await thinker.compareReply(requireCtx(req), reply) });
  });
  router.patch('/resumes/:id', async (req, res) => {
    const { id } = parseParams(IdParams, req);
    res.json(await resumes.patch(requireCtx(req), id, parseBody(ReachResumePatchSchema, req)));
  });
  router.get('/resumes/:id/pdf', async (req, res) => {
    const { name, data } = await resumes.pdf(requireCtx(req), parseParams(IdParams, req).id);
    res
      .type('application/pdf')
      .set('content-disposition', `attachment; filename="${name}"`)
      .send(Buffer.from(data));
  });
  router.get('/profile/pdf', async (req, res) => {
    const { name, data } = await resumes.preview(requireCtx(req));
    res
      .type('application/pdf')
      .set('content-disposition', `attachment; filename="${name}"`)
      .send(Buffer.from(data));
  });
  router.get('/profile', async (req, res) => {
    res.json(await profile.get(requireCtx(req)));
  });
  router.put('/profile', async (req, res) => {
    res.json(await profile.save(requireCtx(req), parseBody(ReachProfileSchema, req)));
  });
  router.post('/profile/import', async (req, res) => {
    const { text, reply } = parseBody(ReachImportSchema, req);
    res.json(await profile.read(requireCtx(req), text, reply));
  });
  router.post('/profile/import/prompt', (req, res) => {
    requireCtx(req);
    res.json(profile.prompt(parseBody(ReachImportSchema, req).text));
  });
  router.get('/skills', async (req, res) => {
    res.json(await profile.skills(requireCtx(req)));
  });
  router.put('/skills/mark', async (req, res) => {
    res.json(await profile.mark(requireCtx(req), parseBody(ReachSkillMarkSchema, req)));
  });
  router.get('/suggestions', async (req, res) => {
    res.json(await mail.list(requireCtx(req)));
  });
  router.post('/suggestions/:id', async (req, res) => {
    const { id } = parseParams(IdParams, req);
    await mail.answer(requireCtx(req), id, parseBody(ReachSuggestionAnswerSchema, req));
    res.status(204).end();
  });
  router.get('/state', async (req, res) => {
    res.json(await runs.state(requireCtx(req)));
  });
  router.post('/check', async (req, res) => {
    const ctx = requireCtx(req);
    await upgrade.run(ctx);
    await finder.check(ctx, { deadline: new Date(Date.now() + CHECK_MS) });
    res.json(await runs.state(ctx));
  });
  router.get('/settings', async (req, res) => {
    res.json(await runs.settings(requireCtx(req)));
  });
  router.put('/settings', async (req, res) => {
    const ctx = requireCtx(req);
    const saved = await runs.saveSettings(ctx, parseBody(ReachSettingsSchema, req));
    await jobs.rejudge(ctx, { skills: false });
    res.json(saved);
  });

  router.get('/jobs', async (req, res) => {
    res.json(await jobs.list(requireCtx(req)));
  });
  router.post('/jobs', async (req, res) => {
    res.status(201).json(await jobs.add(requireCtx(req), parseBody(ReachJobInputSchema, req)));
  });
  router.get('/jobs/:id', async (req, res) => {
    res.json(await jobs.get(requireCtx(req), parseParams(IdParams, req).id));
  });
  router.patch('/jobs/:id', async (req, res) => {
    const { id } = parseParams(IdParams, req);
    res.json(await jobs.patch(requireCtx(req), id, parseBody(ReachJobPatchSchema, req)));
  });

  router.get('/companies', async (req, res) => {
    res.json(await companies.list(requireCtx(req)));
  });
  router.post('/companies', async (req, res) => {
    res
      .status(201)
      .json(await companies.create(requireCtx(req), parseBody(ReachCompanyInputSchema, req)));
  });
  router.post('/companies/starters', async (req, res) => {
    res.json({ added: await companies.addStarters(requireCtx(req)) });
  });
  router.patch('/companies/:id', async (req, res) => {
    const { id } = parseParams(IdParams, req);
    res.json(await companies.update(requireCtx(req), id, parseBody(ReachCompanyPatchSchema, req)));
  });
  router.delete('/companies/:id', async (req, res) => {
    await companies.delete(requireCtx(req), parseParams(IdParams, req).id);
    res.status(204).end();
  });
  return router;
}
