import type { ReachJob, ReachJobHead, ReachJobInput, ReachJobPatch } from '@lesfric/contracts';
import { ConflictError, NotFoundError } from '../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import { assess, keyOf, placeOf } from '../domain/intake.js';
import { hiddenNow, judge } from '../domain/judge.js';
import { parseLink } from '../domain/links.js';
import { asks } from '../domain/skills.js';
import { isTop } from '../domain/top.js';
import { normaliseCompany, tidy } from '../domain/text.js';
import type { Company, Job, Settings, Source, Stage } from '../domain/types.js';
import type { JobBoard, Posting } from '../ports.js';
import type { JobHead, JobPatch, ReachRepository } from '../repositories/reach.repository.js';
import { customSkills } from './finder.service.js';
import { profileHash } from './fit-hash.js';
import type { ResumesService } from './resumes.service.js';
import type { RunsService } from './runs.service.js';

const DAY = 86_400_000;
const EARLY: readonly Stage[] = ['new', 'shortlisted'];

export class JobsService {
  constructor(
    private readonly repository: ReachRepository,
    private readonly runs: RunsService,
    private readonly resumes: ResumesService,
    private readonly boards: JobBoard,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async list(ctx: RequestContext): Promise<ReachJobHead[]> {
    const settings = await this.runs.settings(ctx);
    const jobs = await this.repository.listJobHeads(ctx.userId);
    const head = await this.heads(ctx, settings);
    return jobs.map(head);
  }

  async get(ctx: RequestContext, id: string): Promise<ReachJob> {
    const job = await this.find(ctx, id);
    const head = (await this.heads(ctx, await this.runs.settings(ctx)))(job);
    return {
      ...head,
      asks: job.asks,
      description: job.description,
      note: job.note,
      questions: job.questions,
      history: job.history.map((h) => ({ stage: h.stage, at: h.at.toISOString() })),
      resume: await this.resumes.forJob(ctx, job),
    };
  }

  /** Adds a job by its link. A link that can't be read needs the title and company. */
  async add(ctx: RequestContext, input: ReachJobInput): Promise<ReachJob> {
    const settings = await this.runs.settings(ctx);
    const companies = await this.repository.listCompanies(ctx.userId);
    const link = parseLink(input.url);
    const named = input.company
      ? companies.find((c) => normaliseCompany(c.name) === normaliseCompany(input.company ?? ''))
      : undefined;
    let company: Company | undefined = named;
    let posting: Posting | null = null;
    if (link) {
      company ??= companies.find((c) => sameSource(c.source, link.source));
      if (link.externalId) posting = await this.read(link.source, link.externalId);
    }
    const title = input.title || posting?.title;
    const companyName = input.company || company?.name;
    if (!title || !companyName) {
      throw new ConflictError(
        'DETAILS_NEEDED',
        "That link can't be read here, so give the job's title and company",
      );
    }
    const externalId = posting?.externalId ?? link?.externalId ?? null;
    const existing = (await this.repository.listJobHeads(ctx.userId)).find(
      (j) =>
        j.url === input.url ||
        (externalId !== null && j.externalId === externalId && j.companyName === companyName),
    );
    if (existing) {
      if (existing.stage === 'new' || existing.stage === 'skipped') {
        await this.patch(ctx, existing.id, { stage: 'shortlisted' });
      }
      return this.get(ctx, existing.id);
    }
    const now = this.clock.now();
    const description = tidy(input.description ?? posting?.description ?? '') || null;
    const location = input.location || posting?.location || '';
    const facts = {
      title,
      location,
      remote: posting?.remote,
      description,
      salaryText: posting?.salaryText ?? null,
    };
    const job: Job = {
      id: this.ids.next(),
      companyId: company?.id ?? null,
      companyName,
      externalId,
      otherIds: [],
      origin: 'link',
      alsoOn: [],
      key: keyOf(companyName, title),
      yc: null,
      title,
      location,
      url: input.url,
      applyUrl: posting?.applyUrl ?? input.url,
      description,
      questions: null,
      postedAt: posting?.postedAt ?? null,
      salaryText: facts.salaryText,
      ...assess(facts, 'link', settings, await this.custom(ctx)),
      version: posting?.version ?? null,
      hash: null,
      detailAt: posting && !input.description ? now : null,
      fit: null,
      stage: 'shortlisted',
      history: [{ stage: 'shortlisted', at: now }],
      note: '',
      skipReason: null,
      appliedAt: null,
      resumeId: null,
      followUpAt: null,
      firstSeenAt: now,
      lastSeenAt: now,
      missing: 0,
      closedAt: null,
      announcedAt: now,
    };
    // A feed job already has this id when the company is watched; that one is used.
    if (!(await this.repository.insertJob(ctx.userId, job))) {
      throw new ConflictError('ALREADY_THERE', 'That job is already in the list');
    }
    return this.get(ctx, job.id);
  }

  async patch(ctx: RequestContext, id: string, input: ReachJobPatch): Promise<ReachJob> {
    const job = await this.find(ctx, id);
    const settings = await this.runs.settings(ctx);
    const set: JobPatch = {};
    if (input.note !== undefined) set.note = input.note;
    if (input.skipReason !== undefined) set.skipReason = input.skipReason;
    if (input.description !== undefined) {
      if (job.description && job.detailAt) {
        throw new ConflictError('FROM_FEED', "This description comes from the company's feed");
      }
      const description = tidy(input.description) || null;
      set.description = description;
      set.fit = null;
      set.asks = description ? asks(description, await this.custom(ctx)) : null;
      Object.assign(set, this.judged({ ...job, description }, settings));
    }
    const stage = input.stage;
    if (stage && stage !== job.stage) {
      const now = this.clock.now();
      set.stage = stage;
      set.history = [...job.history, { stage, at: now }];
      if (stage !== 'skipped') set.skipReason = null;
      if (stage === 'applied') {
        set.appliedAt = job.appliedAt ?? now;
        set.followUpAt = new Date(now.getTime() + settings.followUpDays * DAY);
        set.resumeId = await this.resumes.lock(ctx, {
          ...job,
          description: set.description ?? job.description,
        });
      } else if (EARLY.includes(stage)) {
        set.appliedAt = null;
        set.followUpAt = null;
        await this.resumes.unlock(ctx, job.id);
      } else if (stage !== 'skipped') {
        set.followUpAt = null;
      }
    }
    if (input.followUpAt !== undefined) {
      set.followUpAt = input.followUpAt ? new Date(input.followUpAt) : null;
    }
    await this.repository.updateJob(ctx.userId, id, set);
    return this.get(ctx, id);
  }

  /** Judges every stored job again, after the settings or the skill list change. */
  async rejudge(ctx: RequestContext, options: { skills: boolean }): Promise<void> {
    const settings = await this.runs.settings(ctx);
    const custom = await this.custom(ctx);
    let after = '';
    for (;;) {
      const jobs = await this.repository.jobsAfter(ctx.userId, after, 200);
      if (!jobs.length) return;
      for (const job of jobs) {
        await this.repository.updateJob(ctx.userId, job.id, {
          ...this.judged(this.placed(job), settings),
          place: this.placed(job).place,
          ...(options.skills && {
            asks: job.description ? asks(job.description, custom) : null,
          }),
        });
      }
      after = (jobs.at(-1) as Job).id;
    }
  }

  async find(ctx: RequestContext, id: string): Promise<Job> {
    const job = await this.repository.findJob(ctx.userId, id);
    if (!job) throw new NotFoundError('Job', id);
    return job;
  }

  /** A place left unclear is worked out again, since the rules for it have grown. */
  private placed(job: Job): Job {
    if (job.place !== 'remote_unclear') return job;
    const { title, location } = job;
    const place = placeOf(
      { ...job, title, location, remote: true },
      job.origin,
      job.description ?? '',
    );
    return { ...job, place };
  }

  private judged(job: Job, settings: Settings) {
    const judged = judge({ ...job, description: job.description ?? '' }, settings);
    // What a comparison found stays after the rules have run again.
    if (job.fit?.freshersOk === false && judged.verdict === 'maybe') {
      return {
        ...judged,
        verdict: 'out' as const,
        reasons: ['Not open to freshers, going by the description'],
      };
    }
    return judged;
  }

  private async custom(ctx: RequestContext) {
    const profile = await this.repository.getProfile(ctx.userId);
    return customSkills(profile?.skillSet.map((s) => s.name) ?? []);
  }

  private async read(source: Source, externalId: string): Promise<Posting | null> {
    try {
      const none = {
        get: () => Promise.resolve(new Map<string, string>()),
        put: () => Promise.resolve(),
      };
      const { postings } = await this.boards.list(source, { seen: none, titleFits: () => false });
      const found = postings.find((p) => p.externalId === externalId);
      if (!found) return null;
      return { ...found, ...(await this.boards.detail(source, found)) };
    } catch {
      // The title and company typed by the user are enough to keep it.
      return null;
    }
  }

  /** Turns stored jobs into what the list shows, with the company's facts. */
  private async heads(ctx: RequestContext, settings: Settings) {
    const companies = new Map(
      (await this.repository.listCompanies(ctx.userId)).map((c) => [c.id, c]),
    );
    const hash = profileHash(await this.repository.getProfile(ctx.userId));
    const withResume = new Set(await this.repository.resumeJobIds(ctx.userId));
    const now = this.clock.now();
    return (job: JobHead): ReachJobHead => {
      const company = job.companyId ? companies.get(job.companyId) : undefined;
      // Only what nothing has been done with yet can be hidden by a setting.
      const hidden = job.stage === 'new' ? hiddenNow(job, settings, now) : null;
      return {
        id: job.id,
        companyId: job.companyId,
        companyName: job.companyName,
        origin: job.origin,
        alsoOn: job.alsoOn,
        place: job.place,
        yc: job.yc && { batch: job.yc.batch, oneLiner: job.yc.oneLiner, visa: job.yc.visa },
        title: job.title,
        location: job.location,
        url: job.url,
        applyUrl: job.applyUrl,
        postedAt: job.postedAt?.toISOString() ?? null,
        salary: job.salary,
        asks: job.asks?.map(({ any, need }) => ({ any, need })) ?? null,
        verdict: hidden ? 'out' : job.verdict,
        reasons: hidden ? [hidden] : job.reasons,
        fit: job.fit && {
          level: job.fit.level,
          wants: job.fit.wants,
          strengths: job.fit.strengths,
          gaps: job.fit.gaps,
          otherSkills: job.fit.otherSkills,
          years: job.fit.years,
          freshersOk: job.fit.freshersOk,
          stale: job.fit.profileHash !== hash,
        },
        stage: job.stage,
        skipReason: job.skipReason,
        appliedAt: job.appliedAt?.toISOString() ?? null,
        followUpAt: job.followUpAt?.toISOString() ?? null,
        firstSeenAt: job.firstSeenAt.toISOString(),
        lastSeenAt: job.lastSeenAt.toISOString(),
        closedAt: job.closedAt?.toISOString() ?? null,
        group: company?.group ?? null,
        top: company?.favourite === true || isTop(job.companyName),
        payLakh: company?.payLakh ?? null,
        payBasis: company?.payBasis ?? 'unknown',
        payNote: company?.payNote ?? null,
        hasResume: withResume.has(job.id),
      };
    };
  }
}

const sameSource = (a: Source, b: Source) => JSON.stringify(a) === JSON.stringify(b);
