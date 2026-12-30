import type { ReachPrompt, ReachProfile, ReachSkills, ReachSkillMark } from '@lesfric/contracts';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import { resumeText } from '../domain/resume.js';
import { found } from '../domain/skills.js';
import { SKILLS } from '../domain/skills.data.js';
import { EMPTY_PROFILE, type Profile } from '../domain/types.js';
import type { ReachRepository } from '../repositories/reach.repository.js';
import { customSkills } from './finder.service.js';
import type { JobsService } from './jobs.service.js';
import type { ThinkerService } from './thinker.service.js';

/** Spaces, hyphens and case don't matter when looking for a line in the pasted text. */
const squash = (text: string) => text.toLowerCase().replace(/[\s\-‐‑–—]+/g, '');

export class ProfileService {
  constructor(
    private readonly repository: ReachRepository,
    private readonly jobs: JobsService,
    private readonly thinker: ThinkerService,
    private readonly ids: IdGenerator,
  ) {}

  async get(ctx: RequestContext): Promise<ReachProfile> {
    const { skillSet, ...profile } = await this.full(ctx);
    return profile;
  }

  /** The skill set is saved on its own, so this never touches it. */
  async save(ctx: RequestContext, profile: ReachProfile): Promise<ReachProfile> {
    await this.repository.saveProfile(ctx.userId, this.ids.next(), profile);
    return this.get(ctx);
  }

  /** Reads pasted text into the form. Nothing is saved until the user has checked it. */
  async read(
    ctx: RequestContext,
    text: string,
    reply?: string,
  ): Promise<{ draft: ReachProfile; check: string[] }> {
    const read = reply ? this.thinker.importReply(reply) : await this.thinker.read(ctx, text);
    const source = squash(text);
    const check: string[] = [];
    const cut = (value: string, max: number) => value.trim().slice(0, max);
    const draft: ReachProfile = {
      contact: {
        firstName: cut(read.contact.firstName, 80),
        lastName: cut(read.contact.lastName, 80),
        email: cut(read.contact.email, 200),
        phone: cut(read.contact.phone, 40),
        city: cut(read.contact.city, 120),
        links: read.contact.links
          .map((l) => ({
            label: cut(l.label, 40),
            url: /^https?:\/\//.test(l.url)
              ? l.url.replace(/^http:/, 'https:')
              : `https://${l.url}`,
          }))
          .filter((l) => URL.canParse(l.url) && new URL(l.url).hostname.includes('.'))
          .slice(0, 8),
      },
      education: read.education.slice(0, 5).map((e) => ({
        id: this.ids.next(),
        school: cut(e.school, 200),
        degree: cut(e.degree, 200),
        dates: cut(e.dates, 80),
        detail: cut(e.detail, 200),
      })),
      items: read.items
        .filter((i) => i.title.trim())
        .slice(0, 30)
        .map((i) => ({
          id: this.ids.next(),
          kind: i.kind,
          title: cut(i.title, 200),
          organisation: cut(i.organisation, 200),
          subtitle: cut(i.subtitle, 200),
          dates: cut(i.dates, 80),
          stack: cut(i.stack, 400),
          bullets: i.bullets
            .map((b) => cut(b, 600))
            .filter(Boolean)
            .slice(0, 12)
            .map((bullet) => {
              if (!source.includes(squash(bullet))) check.push(bullet);
              return { id: this.ids.next(), text: bullet };
            }),
        })),
      skills: read.skills.slice(0, 15).map((g) => ({
        id: this.ids.next(),
        group: cut(g.group, 80),
        items: g.items
          .map((s) => cut(s, 80))
          .filter(Boolean)
          .slice(0, 40),
      })),
      answers: (await this.full(ctx)).answers,
    };
    return { draft, check };
  }

  /** What to ask a chat for, to read pasted resume text. */
  prompt(text: string): ReachPrompt {
    return { prompt: this.thinker.importPrompt(text), jobs: 0 };
  }

  async skills(ctx: RequestContext): Promise<ReachSkills> {
    const profile = await this.full(ctx);
    const custom = customSkills(profile.skillSet.map((s) => s.name));
    return {
      skills: [
        ...SKILLS.map(({ name, area, after }) => ({ name, area, after })),
        ...custom.map((name) => ({ name, area: 'Other', after: null })),
      ],
      onResume: found(resumeText(profile), custom),
      skillSet: profile.skillSet,
    };
  }

  async mark(ctx: RequestContext, mark: ReachSkillMark): Promise<ReachSkills> {
    const profile = await this.full(ctx);
    const known = SKILLS.find((s) => s.name.toLowerCase() === mark.name.toLowerCase());
    const name = known?.name ?? mark.name;
    const before = profile.skillSet.find((s) => s.name.toLowerCase() === name.toLowerCase());
    const skillSet = profile.skillSet.filter((s) => s !== before);
    if (mark.level) skillSet.push({ name: before?.name ?? name, level: mark.level });
    await this.repository.saveProfile(ctx.userId, this.ids.next(), {
      skillSet: skillSet.slice(-200),
    });
    // A new or removed skill of the user's own changes what jobs are found to ask.
    if (!known && !before !== !mark.level) await this.jobs.rejudge(ctx, { skills: true });
    return this.skills(ctx);
  }

  private async full(ctx: RequestContext): Promise<Profile> {
    return { ...EMPTY_PROFILE, ...(await this.repository.getProfile(ctx.userId)) };
  }
}
