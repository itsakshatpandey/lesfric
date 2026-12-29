import type { ReachMail, ReachSuggestion } from '@lesfric/contracts';
import { ConflictError, NotFoundError } from '../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import { assess, keep, keyOf } from '../domain/intake.js';
import { linkedInAlerts, names, stageOf } from '../domain/mail.js';
import { normaliseCompany, normaliseTitle } from '../domain/text.js';
import type { Job, Stage } from '../domain/types.js';
import type { JobHead, ReachRepository } from '../repositories/reach.repository.js';
import type { JobsService } from './jobs.service.js';
import type { RunsService } from './runs.service.js';

/** Stages a mail can be about: something was already sent. */
const SENT: readonly Stage[] = ['applied', 'test', 'interview', 'offer'];

export class MailService {
  constructor(
    private readonly repository: ReachRepository,
    private readonly runs: RunsService,
    private readonly jobs: JobsService,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  /** Takes in mail from the user's script. Only suggests; nothing is moved. */
  async receive(
    ctx: RequestContext,
    mail: ReachMail,
  ): Promise<{ suggestions: number; jobs: number }> {
    const settings = await this.runs.settings(ctx);
    const known = new Set(
      await this.repository.knownMailIds(
        ctx.userId,
        mail.messages.map((m) => m.id),
      ),
    );
    const heads = await this.repository.listJobHeads(ctx.userId);
    const sent = heads.filter((j) => SENT.includes(j.stage));
    const companies = await this.repository.listCompanies(ctx.userId);
    let suggestions = 0;
    let added = 0;
    for (const message of mail.messages) {
      if (known.has(message.id)) continue;
      if (/linkedin\.com/i.test(message.from)) {
        for (const alert of linkedInAlerts(message.text)) {
          const facts = {
            title: alert.title,
            location: alert.location,
            description: null,
            salaryText: null,
          };
          if (!keep(facts, 'mail', settings)) continue;
          const company = companies.find(
            (c) => normaliseCompany(c.name) === normaliseCompany(alert.company),
          );
          const key = keyOf(company?.name ?? alert.company, alert.title);
          if ((await this.repository.jobsByKeys(ctx.userId, [key])).length) continue;
          const url = `https://www.linkedin.com/jobs/view/${alert.id}`;
          if (heads.some((j) => j.externalId === `mail:${alert.id}`)) continue;
          if (
            await this.repository.insertJob(
              ctx.userId,
              this.mailJob(alert, company?.id, key, url, assess(facts, 'mail', settings, [])),
            )
          ) {
            added++;
          }
        }
        continue;
      }
      const stage = stageOf(message);
      if (!stage) continue;
      const about = sent.filter((j) => names(message, j.companyName));
      const first = about[0];
      if (!first) continue;
      const text = normaliseTitle(`${message.subject} ${message.text}`);
      const titled = about.filter((j) => text.includes(normaliseTitle(j.title)));
      const job = about.length === 1 ? first : titled.length === 1 ? titled[0] : undefined;
      if (job?.stage === stage) continue;
      await this.repository.insertMail(ctx.userId, {
        id: this.ids.next(),
        messageId: message.id,
        jobId: job?.id ?? null,
        company: first.companyName,
        stage,
        subject: message.subject,
        at: new Date(message.at),
        status: 'open',
      });
      suggestions++;
    }
    return { suggestions, jobs: added };
  }

  async list(ctx: RequestContext): Promise<ReachSuggestion[]> {
    const mail = await this.repository.openMail(ctx.userId);
    if (!mail.length) return [];
    const heads = await this.repository.listJobHeads(ctx.userId);
    const byId = new Map(heads.map((j) => [j.id, j]));
    return mail.map((m) => ({
      id: m.id,
      jobId: m.jobId,
      company: m.company,
      title: (m.jobId && byId.get(m.jobId)?.title) || null,
      stage: m.stage,
      subject: m.subject,
      at: m.at.toISOString(),
      choices: m.jobId ? [] : this.choices(heads, m.company),
    }));
  }

  async answer(
    ctx: RequestContext,
    id: string,
    input: { accept: boolean; jobId?: string | undefined },
  ) {
    const mail = await this.repository.findMail(ctx.userId, id);
    if (!mail) throw new NotFoundError('Suggestion', id);
    if (input.accept) {
      const jobId = mail.jobId ?? input.jobId;
      if (!jobId) throw new ConflictError('WHICH_JOB', 'Say which role this is about');
      await this.jobs.patch(ctx, jobId, { stage: mail.stage });
    }
    await this.repository.setMailStatus(ctx.userId, id, input.accept ? 'accepted' : 'dismissed');
  }

  private choices(heads: JobHead[], company: string) {
    return heads
      .filter((j) => j.companyName === company && SENT.includes(j.stage))
      .map((j) => ({ jobId: j.id, title: j.title }));
  }

  private mailJob(
    alert: { id: string; title: string; company: string; location: string },
    companyId: string | undefined,
    key: string,
    url: string,
    facts: ReturnType<typeof assess>,
  ): Job {
    const now = this.clock.now();
    return {
      id: this.ids.next(),
      companyId: companyId ?? null,
      companyName: alert.company,
      externalId: `mail:${alert.id}`,
      otherIds: [],
      origin: 'mail',
      alsoOn: [],
      key,
      yc: null,
      title: alert.title,
      location: alert.location,
      url,
      applyUrl: url,
      description: null,
      questions: null,
      postedAt: null,
      salaryText: null,
      ...facts,
      version: null,
      hash: null,
      detailAt: null,
      fit: null,
      stage: 'new',
      history: [],
      note: '',
      skipReason: null,
      appliedAt: null,
      resumeId: null,
      followUpAt: null,
      firstSeenAt: now,
      lastSeenAt: now,
      missing: 0,
      closedAt: null,
      announcedAt: null,
    };
  }
}
