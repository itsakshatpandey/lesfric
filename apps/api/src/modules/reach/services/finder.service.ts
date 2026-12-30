import { createHash } from 'node:crypto';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import { HttpError } from '../adapters/http.js';
import { ServiceStopped, type Limiter } from '../adapters/limiter.js';
import { oldest, tooOld } from '../domain/age.js';
import { titleFits } from '../domain/filters.js';
import { assess, keep, keyOf, rank, sameness, type Incoming } from '../domain/intake.js';
import { parseLink } from '../domain/links.js';
import { isBulk, isTop } from '../domain/top.js';
import { SKILLS } from '../domain/skills.data.js';
import { normaliseCompany, normaliseTitle } from '../domain/text.js';
import type { Company, Job, Settings, Summary, YcFacts } from '../domain/types.js';
import type { Aggregator, BoardPosting, JobBoard, Posting, SeenStore } from '../ports.js';
import type { JobHead, ReachRepository } from '../repositories/reach.repository.js';
import type { RunsService } from './runs.service.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const LOCK_MS = 10 * MINUTE;
const HOURLY_MS = 50 * MINUTE;
const DAILY_MS = 20 * HOUR;
/** A job no list has shown for this long is gone, where a list is never complete. */
const STALE_MS = 14 * 24 * HOUR;
const DETAIL_MS = 7 * 24 * HOUR;
const WORKERS = 8;
/** Of those, how many take daily companies first, so that they never starve. */
const FOR_DAILY = 2;
const DETAILS = 3;
/** Workers on one kind of feed at once, so that a slow one can't hold them all. */
const PER_KIND = 3;
const EMPTIED = 'Suddenly shows no jobs. The feed may have moved.';

interface Run {
  userId: string;
  settings: Settings;
  custom: string[];
  summary: Summary;
  seen: SeenStore;
  companies: Company[];
  /** False once the deadline has passed. */
  open: () => boolean;
}

const hashOf = (title: string, description: string) =>
  createHash('sha256').update(sameness(title, description)).digest('hex');

async function inBatches<T>(items: T[], size: number, work: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(work));
  }
}

/** A rate limit, which says nothing about the company. */
const refused = (err: unknown) =>
  err instanceof ServiceStopped || (err instanceof HttpError && err.status === 429);

const message = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 300);

export class FinderService {
  constructor(
    private readonly repository: ReachRepository,
    private readonly runs: RunsService,
    private readonly boards: JobBoard,
    private readonly aggregators: readonly Aggregator[],
    private readonly limiter: Limiter,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  /** Reads what is due. Does nothing when a check is already running. */
  async check(ctx: RequestContext, options: { deadline: Date }): Promise<Summary | null> {
    const settings = await this.runs.settings(ctx);
    const state = await this.repository.state(ctx.userId, this.ids.next());
    const now = this.clock.now();
    const until = new Date(now.getTime() + LOCK_MS);
    if (!(await this.repository.lockCheck(ctx.userId, now, until))) return null;

    const summary: Summary = { companies: 0, failed: 0, found: 0, added: 0, changed: 0, closed: 0 };
    try {
      this.limiter.reset();
      const profile = await this.repository.getProfile(ctx.userId);
      const run: Run = {
        userId: ctx.userId,
        settings,
        custom: customSkills(profile?.skillSet.map((s) => s.name) ?? []),
        summary,
        seen: this.seenStore(ctx.userId),
        companies: await this.repository.listCompanies(ctx.userId),
        open: () => this.clock.now() < options.deadline,
      };
      const due = this.due(run.companies, now);
      const boards = this.aggregators.filter((a) => {
        const last = state.boards[a.name]?.at;
        // A little early is fine: the schedule that calls this isn't exact.
        return (
          !last || now.getTime() - new Date(last).getTime() >= a.everyHours * HOUR - 5 * MINUTE
        );
      });
      const { open } = run;
      const busy = new Map<string, number>();
      const kindOf = (c: Company) => (c.source.kind === 'site' ? c.source.site : c.source.kind);
      const take = (queue: Company[]) => {
        const at = queue.findIndex((c) => (busy.get(kindOf(c)) ?? 0) < PER_KIND);
        return queue.length ? queue.splice(Math.max(at, 0), 1)[0] : undefined;
      };
      const worker = async (dailyFirst: boolean) => {
        while (open()) {
          const company = dailyFirst
            ? (take(due.daily) ?? take(due.hourly))
            : (take(due.hourly) ?? take(due.daily));
          if (!company) return;
          const kind = kindOf(company);
          busy.set(kind, (busy.get(kind) ?? 0) + 1);
          await this.readCompany(run, company);
          busy.set(kind, (busy.get(kind) ?? 1) - 1);
        }
      };
      await Promise.all([
        ...Array.from({ length: WORKERS }, (_, i) => worker(i < FOR_DAILY)),
        // One at a time beside the companies, since they are few requests.
        (async () => {
          for (const board of boards) if (open()) await this.readBoard(run, board);
        })(),
      ]);
      await this.closeStale(run);
    } finally {
      await this.repository.patchState(ctx.userId, {
        checkingUntil: null,
        lastCheckAt: this.clock.now(),
        lastSummary: summary,
        notes: this.limiter
          .stopped()
          .map((name) => `${name} refused requests, so it waits for the next check.`),
      });
    }
    return summary;
  }

  /** The companies wanted most first, then the longest unchecked. */
  private due(companies: Company[], now: Date) {
    const first = (c: Company) => c.favourite || isTop(c.name);
    const age = (c: Company) =>
      c.lastCheckedAt ? now.getTime() - c.lastCheckedAt.getTime() : Infinity;
    const pick = (cadence: Company['cadence'], after: number) =>
      companies
        .filter((c) => c.enabled && c.source.kind !== 'manual' && c.cadence === cadence)
        .filter((c) => age(c) >= after)
        .sort(
          (a, b) =>
            Number(first(b)) - Number(first(a)) ||
            (a.lastCheckedAt?.getTime() ?? 0) - (b.lastCheckedAt?.getTime() ?? 0),
        );
    return { hourly: pick('hourly', HOURLY_MS), daily: pick('daily', DAILY_MS) };
  }

  private seenStore(userId: string): SeenStore {
    return {
      get: async (source) =>
        new Map((await this.repository.seenPages(userId, source)).map((p) => [p.url, p.lastmod])),
      put: (source, pages) =>
        this.repository.markSeen(
          userId,
          source,
          pages.map((p) => ({ ...p, id: this.ids.next() })),
        ),
    };
  }

  private async readCompany(run: Run, company: Company): Promise<void> {
    const at = this.clock.now();
    try {
      const listing = await this.boards.list(company.source, {
        seen: run.seen,
        titleFits: (title) => titleFits(title, run.settings),
        since: oldest(run.settings, at),
      });
      run.summary.companies++;
      run.summary.found += listing.total;
      const emptied = listing.total === 0 && (company.lastTotal ?? 0) > 0;
      const stored = await this.repository.jobsOfCompany(run.userId, company.id);
      const { problem, cut } = await this.store(run, company, listing.postings, stored);
      const present = new Set(listing.present ?? listing.postings.map((p) => p.externalId));
      for (const job of stored) {
        if (job.origin !== 'feed' || !job.externalId) continue;
        const ids = [job.externalId, ...job.otherIds];
        if (ids.some((id) => present.has(id))) {
          if (job.missing || job.closedAt) {
            await this.repository.updateJob(run.userId, job.id, { missing: 0, closedAt: null });
          }
        } else if (listing.complete && present.size && !job.closedAt) {
          const missing = job.missing + 1;
          if (missing >= 2) run.summary.closed++;
          await this.repository.updateJob(run.userId, job.id, {
            missing,
            ...(missing >= 2 && { closedAt: at }),
          });
        }
      }
      await this.repository.updateCompany(run.userId, company.id, {
        // Cut short by the deadline, it stays first in line for the rest.
        ...(!cut && { lastCheckedAt: at }),
        lastOkAt: at,
        lastError: emptied ? EMPTIED : problem,
        // Kept while the list is empty, so that the warning stays.
        ...(!emptied && { lastTotal: listing.total }),
      });
    } catch (err) {
      // Left unchecked, so that it is first in line next time.
      if (refused(err)) return;
      run.summary.failed++;
      await this.repository.updateCompany(run.userId, company.id, {
        lastCheckedAt: at,
        lastError: message(err),
      });
    }
  }

  /** Adds and updates the company's postings. Returns a problem worth showing. */
  private async store(
    run: Run,
    company: Company,
    postings: Posting[],
    stored: JobHead[],
  ): Promise<{ problem: string | null; cut: boolean }> {
    let cut = false;
    const byId = new Map<string, JobHead>();
    for (const job of stored) {
      for (const id of [job.externalId, ...job.otherIds]) if (id) byId.set(id, job);
    }
    let failed = 0;
    let tried = 0;
    let problem: string | null = null;
    const work: { posting: Posting; job: JobHead | null; detail: boolean }[] = [];
    for (const posting of postings) {
      const job = byId.get(posting.externalId) ?? null;
      if (!job && !keep({ ...posting }, 'feed', run.settings)) continue;
      if (!job && tooOld(posting, run.settings, this.clock.now())) continue;
      // A second address of a merged job says nothing new about it.
      if (job && job.externalId !== posting.externalId) continue;
      const stale =
        !job?.detailAt || this.clock.now().getTime() - job.detailAt.getTime() > DETAIL_MS;
      const moved = posting.version === null ? stale : job?.version !== posting.version;
      work.push({ posting, job, detail: !job || moved });
      if (job)
        await this.repository.updateJob(run.userId, job.id, { lastSeenAt: this.clock.now() });
    }

    const read: { posting: Posting; job: JobHead | null; detailed: boolean; extra: object }[] = [];
    await inBatches(work, DETAILS, async ({ posting, job, detail }) => {
      // A list that carries the description can be compared without asking again.
      if (!detail && posting.description === null) return;
      if (!detail) return void read.push({ posting, job, detailed: false, extra: {} });
      if (!run.open()) return void (cut = true);
      tried++;
      try {
        const found = await this.boards.detail(company.source, posting);
        const { questions, ...rest } = found;
        read.push({
          posting: { ...posting, ...rest },
          job,
          detailed: true,
          extra: questions ? { questions } : {},
        });
      } catch (err) {
        if (refused(err)) return;
        failed++;
        problem = message(err);
      }
    });

    // One at a time from here, so that twins are seen by each other.
    const twins = new Map<string, JobHead | Job>(
      stored.filter((j) => j.hash && !j.closedAt).map((j) => [j.hash as string, j]),
    );
    for (const { posting, job, detailed, extra } of read) {
      const description = posting.description ?? '';
      const hash = hashOf(posting.title, description);
      const incoming: Incoming = { ...posting };
      // An empty page doesn't wipe a description, pasted or read before.
      if (job && !description) continue;
      if (job) {
        const placed = assess(incoming, job.origin, run.settings, run.custom).place;
        const changed = job.hash !== hash || (!job.otherIds.length && placed !== job.place);
        const facts = changed
          ? assess({ ...incoming, yc: job.yc }, 'feed', run.settings, run.custom)
          : {};
        if (changed) run.summary.changed++;
        await this.repository.updateJob(run.userId, job.id, {
          ...(changed && {
            ...facts,
            title: posting.title,
            description,
            hash,
            salaryText: posting.salaryText,
            ...(job.stage === 'new' || job.stage === 'shortlisted' ? { fit: null } : {}),
          }),
          ...extra,
          url: posting.url,
          applyUrl: posting.applyUrl,
          ...(!job.otherIds.length && { location: posting.location }),
          version: posting.version,
          ...(detailed && { detailAt: this.clock.now() }),
        });
        continue;
      }
      const twin = twins.get(hash);
      if (twin) {
        await this.merge(run, twin, posting);
        continue;
      }
      const added = await this.add(run, {
        company,
        companyName: company.name,
        origin: 'feed',
        posting,
        hash,
        extra,
        yc: null,
      });
      if (added) twins.set(hash, added);
    }
    return { problem: tried && failed === tried ? problem : null, cut };
  }

  private async merge(run: Run, twin: JobHead | Job, posting: Posting) {
    if (twin.otherIds.includes(posting.externalId) || twin.externalId === posting.externalId)
      return;
    twin.otherIds = [...twin.otherIds, posting.externalId];
    if (posting.location && !twin.location.includes(posting.location)) {
      twin.location = `${twin.location} / ${posting.location}`.slice(0, 500);
    }
    await this.repository.updateJob(run.userId, twin.id, {
      otherIds: twin.otherIds,
      location: twin.location,
    });
  }

  /**
   * Stores a new posting, unless another source already has the job. A better source takes
   * over the stored one, so that what the user did with it is kept.
   */
  private async add(
    run: Run,
    input: {
      company: Company | null;
      companyName: string;
      origin: Job['origin'];
      posting: Posting & { remote?: boolean; allowed?: string[]; firstSeenAt?: Date };
      hash: string;
      extra: object;
      yc: YcFacts | null;
    },
  ): Promise<Job | null> {
    const { company, companyName, origin, posting, hash, extra, yc } = input;
    const key = keyOf(companyName, posting.title);
    const now = this.clock.now();
    const facts = assess({ ...posting, yc }, origin, run.settings, run.custom);
    const fields = {
      origin,
      companyId: company?.id ?? null,
      companyName,
      externalId: posting.externalId,
      title: posting.title,
      location: posting.location,
      url: posting.url,
      applyUrl: posting.applyUrl,
      description: posting.description,
      postedAt: posting.postedAt,
      salaryText: posting.salaryText,
      version: posting.version,
      hash,
      detailAt: now,
      lastSeenAt: now,
      missing: 0,
      closedAt: null,
      ...extra,
    };
    const same =
      normaliseTitle(posting.title) === 'several roles'
        ? []
        : await this.repository.jobsByKeys(run.userId, [key]);
    const other = same.find((j) => rank(j.origin) !== rank(origin));
    if (other) {
      const also = (o: Job['origin']) => [...new Set([...other.alsoOn, o])];
      if (rank(origin) < rank(other.origin)) {
        await this.repository.updateJob(run.userId, other.id, {
          ...fields,
          ...assess({ ...posting, yc: other.yc }, origin, run.settings, run.custom),
          yc: other.yc,
          otherIds: [],
          alsoOn: also(other.origin),
        });
      } else {
        await this.repository.updateJob(run.userId, other.id, {
          alsoOn: also(origin),
          ...(yc && !other.yc && { yc }),
        });
      }
      return null;
    }
    const twin = origin === 'map' && same.find((j) => j.origin === 'map');
    if (twin) {
      await this.merge(run, twin, posting);
      return null;
    }
    const job: Job = {
      id: this.ids.next(),
      questions: null,
      ...fields,
      ...facts,
      yc,
      key,
      otherIds: [],
      alsoOn: [],
      fit: null,
      stage: 'new',
      history: [],
      note: '',
      skipReason: null,
      appliedAt: null,
      resumeId: null,
      followUpAt: null,
      firstSeenAt: posting.firstSeenAt ?? now,
      announcedAt: null,
    };
    if (!(await this.repository.insertJob(run.userId, job))) return null;
    run.summary.added++;
    return job;
  }

  private async readBoard(run: Run, board: Aggregator): Promise<void> {
    const at = this.clock.now();
    try {
      const postings = await board.read(run.seen);
      const stored = new Map<string, JobHead>();
      /** Openings kept as another city of a job. */
      const merged = new Set<string>();
      for (const job of await this.repository.jobsOfOrigin(run.userId, board.origin)) {
        if (job.externalId) stored.set(job.externalId, job);
        if (board.origin === 'map') job.otherIds.forEach((id) => merged.add(id));
      }
      const companies = new Map(run.companies.map((c) => [normaliseCompany(c.name), c]));
      let problem: string | null = null;
      for (const posting of postings) {
        const company = companies.get(normaliseCompany(posting.company)) ?? null;
        if (
          (board.origin === 'adzuna' || board.origin === 'map') &&
          (company?.group === 'services' || (!company && isBulk(posting.company)))
        ) {
          continue;
        }
        if (!posting.company) continue;
        if (merged.has(posting.externalId)) continue;
        const job = stored.get(posting.externalId) ?? null;
        if (!job && !keep({ ...posting }, board.origin, run.settings)) continue;
        if (!job && tooOld(posting, run.settings, at)) continue;
        if (!job && board.origin === 'map' && readsItself(run, posting)) continue;
        if (!run.open()) break;
        try {
          await this.boardJob(run, board, posting, job, company);
        } catch (err) {
          if (err instanceof ServiceStopped) break;
          problem = message(err);
        }
      }
      await this.repository.setBoard(run.userId, board.name, { at, error: problem });
    } catch (err) {
      if (err instanceof ServiceStopped) return;
      await this.repository.setBoard(run.userId, board.name, { at, error: message(err) });
    }
  }

  private async boardJob(
    run: Run,
    board: Aggregator,
    posting: BoardPosting,
    job: JobHead | null,
    company: Company | null,
  ) {
    const now = this.clock.now();
    const stale = !job?.detailAt || now.getTime() - job.detailAt.getTime() > DETAIL_MS;
    const needsDetail = !!board.detail && stale;
    if (job) {
      await this.repository.updateJob(run.userId, job.id, { lastSeenAt: now, closedAt: null });
      if (board.detail ? !needsDetail : posting.description === null) return;
    }
    const full = needsDetail ? { ...posting, ...(await board.detail?.(posting)) } : posting;
    const description = full.description ?? '';
    const hash = hashOf(full.title, description);
    const yc = full.yc ?? null;
    if (!job) {
      // The page itself may give a date that the list didn't.
      if (tooOld(full, run.settings, now)) return;
      await this.add(run, {
        company,
        companyName: company?.name ?? full.company,
        origin: board.origin,
        posting: full,
        hash,
        extra: 'questions' in full && full.questions ? { questions: full.questions } : {},
        yc,
      });
      return;
    }
    // A page that gave nothing doesn't wipe what was read before.
    if (!description && job.hash) return;
    if (job.hash === hash) {
      if (needsDetail) await this.repository.updateJob(run.userId, job.id, { detailAt: now });
      return;
    }
    run.summary.changed++;
    await this.repository.updateJob(run.userId, job.id, {
      ...assess({ ...full, yc }, board.origin, run.settings, run.custom),
      title: full.title,
      location: full.location,
      description,
      salaryText: full.salaryText,
      hash,
      detailAt: now,
      ...(job.stage === 'new' || job.stage === 'shortlisted' ? { fit: null } : {}),
    });
  }

  /** Jobs that no complete list speaks for close when they stop being seen. */
  private async closeStale(run: Run) {
    const now = this.clock.now();
    for (const job of await this.repository.listJobHeads(run.userId)) {
      if (job.closedAt || job.origin === 'link' || job.origin === 'mail') continue;
      if (now.getTime() - job.lastSeenAt.getTime() < STALE_MS) continue;
      run.summary.closed++;
      await this.repository.updateJob(run.userId, job.id, { closedAt: now });
    }
  }
}

/** Whether the job's company is read from its own site, which is quicker and says more. */
function readsItself(run: Run, posting: BoardPosting): boolean {
  const link = parseLink(posting.url);
  if (!link) return false;
  const source = JSON.stringify(link.source);
  return run.companies.some(
    (c) => c.enabled && c.lastOkAt && !c.lastError && JSON.stringify(c.source) === source,
  );
}

/** The user's own skills that the list doesn't have. */
export const customSkills = (names: string[]): string[] => {
  const known = new Set(SKILLS.map((s) => s.name.toLowerCase()));
  return names.filter((n) => !known.has(n.toLowerCase()));
};
