import { z } from 'zod';
import { ConflictError } from '../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import {
  candidate,
  COMPARE_SCHEMA,
  COMPARE_SYSTEM,
  IMPORT_SCHEMA,
  IMPORT_SYSTEM,
  jobBlock,
  resumeBlock,
  TAILOR_SCHEMA,
  TAILOR_SYSTEM,
} from '../domain/prompts.js';
import { EMPTY_PROFILE, type Job, type Profile, type Usage } from '../domain/types.js';
import { ThinkerError, type Thinker } from '../ports.js';
import type { JobHead, ReachRepository } from '../repositories/reach.repository.js';
import { profileHash } from './fit-hash.js';
import type { RunsService } from './runs.service.js';

const PER_CALL = 10;
const HOUR = 3_600_000;
const TOKEN_EXPIRED =
  'The Claude token has expired. Run `claude setup-token` and update the secret.';

const str = z.string();
const strings = z.array(str);

const Comparison = z.object({
  jobs: z.array(
    z.object({
      id: str,
      level: z.enum(['strong', 'good', 'weak']),
      wants: str,
      strengths: strings,
      gaps: strings,
      otherSkills: strings,
      years: z.number().nullable(),
      freshersOk: z.boolean().nullable(),
    }),
  ),
});

const Tailoring = z.object({
  items: z.array(z.object({ id: str, bullets: z.array(z.object({ id: str, text: str })) })),
  skills: z.array(z.object({ id: str, items: strings })),
  extraSkills: strings,
  gaps: strings,
  answers: z.array(z.object({ id: str, answer: str.nullable() })),
});

const Imported = z.object({
  contact: z.object({
    firstName: str,
    lastName: str,
    email: str,
    phone: str,
    city: str,
    links: z.array(z.object({ label: str, url: str })),
  }),
  education: z.array(z.object({ school: str, degree: str, dates: str, detail: str })),
  items: z.array(
    z.object({
      kind: z.enum(['experience', 'project', 'other']),
      title: str,
      organisation: str,
      subtitle: str,
      dates: str,
      stack: str,
      bullets: strings,
    }),
  ),
  skills: z.array(z.object({ group: str, items: strings })),
});

export type Imported = z.infer<typeof Imported>;
export type TailorReply = z.infer<typeof Tailoring>;

type Counter = 'scoreCalls' | 'resumes' | 'autoResumes';

/** Everything that asks Claude: within the day's limits, and pausing when it says to. */
export class ThinkerService {
  constructor(
    private readonly repository: ReachRepository,
    private readonly runs: RunsService,
    private readonly thinker: Thinker,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  /** Why Claude can't be asked now, or null when it can. */
  async blocked(ctx: RequestContext, counter: Counter): Promise<string | null> {
    if (!this.thinker.enabled) return 'AI is switched off on this server';
    const settings = await this.runs.settings(ctx);
    const state = await this.repository.state(ctx.userId, this.ids.next());
    if (state.aiPausedUntil && state.aiPausedUntil > this.clock.now()) {
      return 'Claude said to slow down, so it is paused for an hour';
    }
    const cap = {
      scoreCalls: settings.scoreCallsPerDay,
      resumes: settings.resumesPerDay,
      autoResumes: settings.autoResumesPerDay,
    }[counter];
    return (await this.runs.usage(ctx))[counter] >= cap ? "Today's limit is used up" : null;
  }

  /** Compares waiting jobs, or one job, with the profile. Returns how many were done. */
  async compare(ctx: RequestContext, options: { calls: number; job?: Job }): Promise<number> {
    const profile = await this.profile(ctx);
    if (!profile.items.length) {
      if (options.job) throw new ConflictError('NO_PROFILE', 'Add your resume to get fit notes');
      return 0;
    }
    const settings = await this.runs.settings(ctx);
    const queue = options.job ? [options.job.id] : await this.queue(ctx);
    let done = 0;
    for (let call = 0; call < options.calls && call * PER_CALL < queue.length; call++) {
      const why = await this.blocked(ctx, 'scoreCalls');
      if (why) {
        if (options.job) throw new ConflictError('AI_BLOCKED', why);
        break;
      }
      const batch: Job[] = [];
      for (const id of queue.slice(call * PER_CALL, (call + 1) * PER_CALL)) {
        const job = await this.repository.findJob(ctx.userId, id);
        if (job?.description) batch.push(job);
      }
      if (!batch.length) {
        if (options.job) {
          throw new ConflictError('NO_TEXT', "Paste the job's description to compare it");
        }
        continue;
      }
      const reply = await this.ask(ctx, 'scoreCalls', {
        system: COMPARE_SYSTEM,
        prompt: `${candidate(profile, settings.gradYear)}\n\n${batch
          .map((job, i) => jobBlock(String(i + 1), job, 5000))
          .join('\n\n')}`,
        schema: COMPARE_SCHEMA,
        parse: Comparison,
      });
      for (const result of reply.jobs) {
        const job = batch[Number(result.id) - 1];
        if (!job) continue;
        const { id, otherSkills, ...fit } = result;
        const text = (job.description ?? '').toLowerCase();
        const out = result.freshersOk === false && job.verdict === 'maybe';
        await this.repository.updateJob(ctx.userId, job.id, {
          fit: {
            ...fit,
            strengths: fit.strengths.slice(0, 4),
            gaps: fit.gaps.slice(0, 3),
            // Only what the posting itself says.
            otherSkills: otherSkills.filter((s) => s && text.includes(s.toLowerCase())).slice(0, 6),
            profileHash: profileHash(profile),
            at: this.clock.now(),
          },
          ...(out && {
            verdict: 'out' as const,
            reasons: ['Not open to freshers, going by the description'],
          }),
        });
        done++;
      }
    }
    return done;
  }

  async tailor(
    ctx: RequestContext,
    counter: 'resumes' | 'autoResumes',
    job: Job,
    profile: Profile,
    extra: { known: string[]; questions: { id: string; question: string }[] },
  ): Promise<TailorReply> {
    const settings = await this.runs.settings(ctx);
    return this.ask(ctx, counter, {
      system: TAILOR_SYSTEM,
      prompt: [
        candidate(profile, settings.gradYear),
        `Skill groups on the resume: ${JSON.stringify(profile.skills.map((g) => ({ id: g.id, group: g.group, items: g.items })))}`,
        `known: ${JSON.stringify(extra.known)}`,
        jobBlock('1', job, 9000),
        `Questions: ${JSON.stringify(extra.questions)}`,
      ].join('\n\n'),
      schema: TAILOR_SCHEMA,
      parse: Tailoring,
    });
  }

  async read(ctx: RequestContext, text: string): Promise<Imported> {
    const why = await this.blocked(ctx, 'scoreCalls');
    if (why) throw new ConflictError('AI_BLOCKED', `${why}. Fill the form in by hand instead.`);
    return this.ask(ctx, 'scoreCalls', {
      system: IMPORT_SYSTEM,
      prompt: resumeBlock(text),
      schema: IMPORT_SCHEMA,
      parse: Imported,
    });
  }

  private async profile(ctx: RequestContext): Promise<Profile> {
    return { ...EMPTY_PROFILE, ...(await this.repository.getProfile(ctx.userId)) };
  }

  /** Matches first, then recent postings, then companies known to pay well, then the newest. */
  private async queue(ctx: RequestContext): Promise<string[]> {
    const paying = new Set(
      (await this.repository.listCompanies(ctx.userId))
        .filter((c) => c.payBasis === 'reported' || c.payBasis === 'likely')
        .map((c) => c.id),
    );
    const month = this.clock.now().getTime() - 30 * 86_400_000;
    const date = (job: { postedAt: Date | null; firstSeenAt: Date }) =>
      (job.postedAt ?? job.firstSeenAt).getTime();
    const rank = (job: JobHead) =>
      (job.verdict === 'match' ? 4 : 0) +
      (date(job) > month ? 2 : 0) +
      (job.companyId && paying.has(job.companyId) ? 1 : 0);
    return (await this.repository.fitQueue(ctx.userId))
      .sort((a, b) => rank(b) - rank(a) || date(b) - date(a))
      .map((j) => j.id);
  }

  private async ask<T>(
    ctx: RequestContext,
    counter: Counter,
    input: { system: string; prompt: string; schema: object; parse: z.ZodType<T> },
  ): Promise<T> {
    // Counted before asking, so that a failing call can't be repeated without end.
    const usage: Usage = await this.runs.usage(ctx);
    await this.repository.patchState(ctx.userId, {
      usage: { ...usage, [counter]: usage[counter] + 1 },
    });
    try {
      const { system, prompt, schema } = input;
      const reply = input.parse.safeParse(await this.thinker.ask({ system, prompt, schema }));
      if (!reply.success) throw new ThinkerError("Claude's answer wasn't in the expected shape");
      await this.repository.patchState(ctx.userId, { aiError: null, aiPausedUntil: null });
      return reply.data;
    } catch (err) {
      if (!(err instanceof ThinkerError)) throw err;
      await this.repository.patchState(ctx.userId, {
        aiError: err.kind === 'auth' ? TOKEN_EXPIRED : null,
        ...(err.kind === 'limit' && {
          aiPausedUntil: new Date(this.clock.now().getTime() + HOUR),
        }),
      });
      throw new ConflictError(
        'AI_FAILED',
        err.kind === 'auth' ? TOKEN_EXPIRED : `Claude couldn't do that: ${err.message}`,
      );
    }
  }
}
