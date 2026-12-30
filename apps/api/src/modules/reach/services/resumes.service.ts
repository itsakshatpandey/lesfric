import type {
  ReachMakeResume,
  ReachPrompt,
  ReachResume,
  ReachResumePatch,
} from '@lesfric/contracts';
import { ConflictError, NotFoundError } from '../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import { draftable, fill, sameQuestion, usualQuestions } from '../domain/questions.js';
import { contentOf, notShown } from '../domain/resume.js';
import { resumeHtml, shorten } from '../domain/resume-html.js';
import { found } from '../domain/skills.js';
import { assemble, untrueAnswer } from '../domain/truth.js';
import {
  EMPTY_PROFILE,
  type Answer,
  type Job,
  type Profile,
  type Resume,
  type ResumeContent,
} from '../domain/types.js';
import type { PdfExporter } from '../ports.js';
import type { ReachRepository } from '../repositories/reach.repository.js';
import { customSkills } from './finder.service.js';
import type { ThinkerService } from './thinker.service.js';

const pageCount = (pdf: Uint8Array) =>
  Buffer.from(pdf)
    .toString('latin1')
    .match(/\/Type\s*\/Page\b(?!s)/g)?.length ?? 1;

export class ResumesService {
  constructor(
    private readonly repository: ReachRepository,
    private readonly thinker: ThinkerService,
    private readonly pdfs: PdfExporter,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  /**
   * Makes the job's resume: tailored by Claude when it can be, otherwise the full profile
   * fitted to one page. Saved answers and plain facts are filled in either way.
   */
  async make(ctx: RequestContext, job: Job, options: ReachMakeResume = {}): Promise<ReachResume> {
    const current = await this.repository.resumeForJob(ctx.userId, job.id);
    if (current?.lockedAt) {
      throw new ConflictError('LOCKED', 'This is what was sent, so it stays as it is');
    }
    const profile = await this.profile(ctx);
    if (!profile.items.length) {
      throw new ConflictError('NO_PROFILE', 'Add your resume under My resume first');
    }
    const questions = fill(job.questions ?? usualQuestions(job.companyName), profile);
    const plain =
      !options.reply && (options.plain === true || !!(await this.thinker.blocked(ctx, 'resumes')));
    let content: ResumeContent = contentOf(profile);
    let changes: Resume['changes'] = [];
    let refused: Resume['refused'] = [];
    let gaps: string[] = [];
    if (!plain && job.description) {
      const { known, open, extra } = this.wanted(job, profile, questions);
      const reply = options.reply
        ? this.thinker.tailorReply(options.reply)
        : await this.thinker.tailor(ctx, 'resumes', job, profile, extra);
      ({ content, changes, refused } = assemble(profile, reply, known));
      gaps = reply.gaps.slice(0, 8).map((g) => g.slice(0, 200));
      for (const { id, answer } of reply.answers) {
        const target = open.find((o) => o.id === id);
        if (!target || !answer || untrueAnswer(answer, profile)) continue;
        questions[Number(id)] = { ...target.q, answer: answer.slice(0, 3000), from: 'drafted' };
      }
    }
    const fitted = await this.fit(content);
    const resume: Resume = {
      id: current?.id ?? this.ids.next(),
      jobId: job.id,
      content: fitted.content,
      changes,
      refused,
      gaps,
      answers: questions,
      pages: fitted.pages,
      lockedAt: null,
      jobDescription: null,
      general: plain || !job.description,
    };
    await this.repository.saveResume(ctx.userId, resume);
    await this.repository.updateJob(ctx.userId, job.id, { resumeId: resume.id });
    return this.toResponse(ctx, resume, job);
  }

  /** What to ask a chat for, to get this job's resume and answers. */
  async prompt(ctx: RequestContext, job: Job): Promise<ReachPrompt> {
    const profile = await this.profile(ctx);
    if (!profile.items.length) {
      throw new ConflictError('NO_PROFILE', 'Add your resume under My resume first');
    }
    if (!job.description) {
      throw new ConflictError('NO_TEXT', "Paste the job's description first");
    }
    const questions = fill(job.questions ?? usualQuestions(job.companyName), profile);
    const { extra } = this.wanted(job, profile, questions);
    return { prompt: await this.thinker.tailorPrompt(ctx, job, profile, extra), jobs: 1 };
  }

  private wanted(job: Job, profile: Profile, questions: Answer[]) {
    const custom = customSkills(profile.skillSet.map((s) => s.name));
    const shown = new Set(found(profile.skills.flatMap((g) => g.items).join(', ') + ',', custom));
    const asked = new Set((job.asks ?? []).flatMap((a) => a.any));
    // Skills saved as known that the job asks for and the resume lacks.
    const known = profile.skillSet
      .filter((s) => s.level === 'know' && asked.has(s.name) && !shown.has(s.name))
      .map((s) => s.name);
    const open = questions.map((q, i) => ({ q, id: String(i) })).filter(({ q }) => draftable(q));
    const extra = { known, questions: open.map(({ q, id }) => ({ id, question: q.question })) };
    return { known, open, extra };
  }

  async patch(ctx: RequestContext, id: string, input: ReachResumePatch): Promise<ReachResume> {
    const resume = await this.find(ctx, id);
    if (resume.lockedAt) {
      throw new ConflictError('LOCKED', 'This is what was sent, so it stays as it is');
    }
    const job = await this.repository.findJob(ctx.userId, resume.jobId);
    if (!job) throw new NotFoundError('Job', resume.jobId);
    const next: Resume = { ...resume };
    if (input.content) {
      next.content = input.content;
      next.pages = pageCount((await this.print(input.content)).pdf);
    }
    if (input.answers) {
      next.answers = input.answers.map((a) => {
        const before = resume.answers.find((b) => b.question === a.question);
        return before && before.answer === a.answer ? a : { ...a, from: a.answer ? 'you' : null };
      });
      await this.remember(
        ctx,
        next.answers.filter((a) => a.from === 'you'),
      );
    }
    await this.repository.saveResume(ctx.userId, next);
    return this.toResponse(ctx, next, job);
  }

  async pdf(ctx: RequestContext, id: string): Promise<{ name: string; data: Uint8Array }> {
    const resume = await this.find(ctx, id);
    const job = await this.repository.findJob(ctx.userId, resume.jobId);
    const { firstName, lastName } = resume.content.contact;
    const name = [firstName, lastName, job?.companyName ?? '']
      .map((p) => p.replace(/[^A-Za-z0-9]+/g, ''))
      .filter(Boolean)
      .join('_');
    // Drawn again from the text, which is what is kept.
    const printed = await this.print(resume.content);
    return { name: `${name || 'resume'}.pdf`, data: printed.pdf };
  }

  /** The whole profile as it would print. */
  async preview(ctx: RequestContext): Promise<{ name: string; data: Uint8Array }> {
    const { pdf } = await this.print(contentOf(await this.profile(ctx)));
    return { name: 'resume.pdf', data: pdf };
  }

  /** Keeps what was sent: the job's resume, or the general one when none was made. */
  async lock(ctx: RequestContext, job: Job): Promise<string | null> {
    let resume = await this.repository.resumeForJob(ctx.userId, job.id);
    if (resume?.lockedAt) return resume.id;
    if (!resume) {
      const profile = await this.profile(ctx);
      if (!profile.items.length) return null;
      const content = contentOf(profile);
      // Saying it was sent must work even where nothing can be printed.
      const fitted = await this.fit(content).catch(() => ({ content, pages: 1 }));
      resume = {
        id: this.ids.next(),
        jobId: job.id,
        ...fitted,
        changes: [],
        refused: [],
        gaps: [],
        answers: fill(job.questions ?? [], profile),
        lockedAt: null,
        jobDescription: null,
        general: true,
      };
    }
    await this.repository.saveResume(ctx.userId, {
      ...resume,
      lockedAt: this.clock.now(),
      jobDescription: job.description,
    });
    return resume.id;
  }

  async unlock(ctx: RequestContext, jobId: string): Promise<void> {
    const resume = await this.repository.resumeForJob(ctx.userId, jobId);
    if (!resume?.lockedAt) return;
    await this.repository.saveResume(ctx.userId, {
      ...resume,
      lockedAt: null,
      jobDescription: null,
    });
  }

  async forJob(ctx: RequestContext, job: Job): Promise<ReachResume | null> {
    const resume = await this.repository.resumeForJob(ctx.userId, job.id);
    return resume ? this.toResponse(ctx, resume, job) : null;
  }

  private async toResponse(ctx: RequestContext, resume: Resume, job: Job): Promise<ReachResume> {
    const profile = await this.profile(ctx);
    const custom = customSkills(profile.skillSet.map((s) => s.name));
    return {
      ...resume,
      lockedAt: resume.lockedAt?.toISOString() ?? null,
      notShown: notShown(job.asks, resume.content, custom),
    };
  }

  private async find(ctx: RequestContext, id: string): Promise<Resume> {
    const resume = await this.repository.findResume(ctx.userId, id);
    if (!resume) throw new NotFoundError('Resume', id);
    return resume;
  }

  private async profile(ctx: RequestContext): Promise<Profile> {
    return { ...EMPTY_PROFILE, ...(await this.repository.getProfile(ctx.userId)) };
  }

  /** The PDF, in the compact style when the normal one runs over a page. */
  private async print(content: ResumeContent) {
    const normal = await this.pdfs.fromHtml(resumeHtml(content, false));
    if (pageCount(normal) === 1) return { pdf: normal, compact: false };
    return { pdf: await this.pdfs.fromHtml(resumeHtml(content, true)), compact: true };
  }

  /** Gives up the least important lines until it is one page, and never cuts text off. */
  private async fit(content: ResumeContent): Promise<{ content: ResumeContent; pages: number }> {
    let current = content;
    let pages = pageCount((await this.print(current)).pdf);
    for (let attempt = 0; pages > 1 && attempt < 8; attempt++) {
      const next = shorten(current, attempt);
      if (!next) break;
      current = next;
      pages = pageCount((await this.print(current)).pdf);
    }
    return { content: current, pages };
  }

  /** An answer the user typed is asked only once. */
  private async remember(ctx: RequestContext, typed: Answer[]) {
    if (!typed.length) return;
    const profile = await this.profile(ctx);
    const answers = profile.answers.map((a) => ({ ...a }));
    for (const { question, answer } of typed) {
      if (!answer) continue;
      const old = answers.find((a) => sameQuestion(a.question, question));
      if (old) old.answer = answer;
      else answers.push({ id: this.ids.next(), question, answer });
    }
    await this.repository.saveProfile(ctx.userId, this.ids.next(), {
      answers: answers.slice(-200),
    });
  }
}
