import type { CreatePersonRequest, PatchPersonRequest } from '@lesfric/contracts';
import type { UnitOfWork } from '../../../../shared/db/unit-of-work.js';
import { NotFoundError } from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import { addDays, startOfDayInZone, todayIn } from '../../../../shared/time/dates.js';
import type { CaptureApi } from '../../capture/index.js';
import type { ChronicleApi } from '../../chronicle/index.js';
import type { Meeting } from '../domain/stats.js';
import { DEFAULT_TEMPLATE, type Person } from '../domain/types.js';
import type {
  InteractionRepository,
  PersonRepository,
  TemplateRepository,
} from '../repositories/connect.repository.js';
import type { MeetingSource } from './meetings.js';

/** A person plus what their interactions add up to. */
export type PersonView = Person & {
  lastSeen: string | null;
  totalMinutes: number;
  recentMinutes: number;
  interactionCount: number;
};

export class PeopleService {
  constructor(
    private readonly people: PersonRepository,
    private readonly interactions: InteractionRepository,
    private readonly templates: TemplateRepository,
    private readonly meetings: MeetingSource,
    private readonly chronicle: ChronicleApi,
    private readonly capture: CaptureApi,
    private readonly uow: UnitOfWork,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async list(ctx: RequestContext): Promise<PersonView[]> {
    const [people, meetings] = await Promise.all([
      this.people.list(ctx.userId),
      this.meetings.all(ctx),
    ]);
    return people.map((p) => this.view(ctx, p, meetings));
  }

  async get(ctx: RequestContext, id: string): Promise<PersonView> {
    const person = await this.people.findById(ctx.userId, id);
    if (!person) throw new NotFoundError('Person', id);
    return this.view(ctx, person, await this.meetings.all(ctx, { personId: person.id }));
  }

  async create(ctx: RequestContext, input: CreatePersonRequest): Promise<PersonView> {
    const person = await this.people.create({
      id: this.ids.next(),
      userId: ctx.userId,
      name: input.name,
      group: input.group ?? null,
      from: input.from ?? null,
      metAt: input.metAt ?? null,
      dob: input.dob ?? null,
      document: input.document ?? (await this.template(ctx)),
      askNext: input.askNext ?? [],
    });
    return this.view(ctx, person, []);
  }

  async patch(ctx: RequestContext, id: string, input: PatchPersonRequest): Promise<PersonView> {
    const person = await this.people.update(ctx.userId, id, {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.group !== undefined && { group: input.group }),
      ...(input.from !== undefined && { from: input.from }),
      ...(input.metAt !== undefined && { metAt: input.metAt }),
      ...(input.dob !== undefined && { dob: input.dob }),
      ...(input.document !== undefined && { document: input.document }),
      ...(input.askNext !== undefined && { askNext: input.askNext }),
    });
    if (!person) throw new NotFoundError('Person', id);
    return this.view(ctx, person, await this.meetings.all(ctx, { personId: person.id }));
  }

  /**
   * Time entries, thoughts and feelings stay and just stop naming the person.
   * Standalone interactions that were only with them are deleted.
   */
  async delete(ctx: RequestContext, id: string): Promise<void> {
    await this.uow.run(async (tx) => {
      if (!(await this.people.delete(ctx.userId, id, tx))) throw new NotFoundError('Person', id);
      await this.interactions.detachPerson(ctx.userId, id, tx);
      await this.chronicle.detachPerson(ctx.userId, id, tx);
      await this.capture.detachPerson(ctx.userId, id, tx);
    });
  }

  async template(ctx: RequestContext): Promise<string> {
    return (await this.templates.get(ctx.userId)) ?? DEFAULT_TEMPLATE;
  }

  setTemplate(ctx: RequestContext, template: string): Promise<void> {
    return this.templates.set(ctx.userId, template);
  }

  private view(ctx: RequestContext, person: Person, meetings: Meeting[]): PersonView {
    const today = todayIn(ctx.timezone, this.clock);
    const recentFrom = startOfDayInZone(addDays(today, -29), ctx.timezone).getTime();
    let lastSeen: string | null = null;
    let total = 0;
    let recent = 0;
    let count = 0;
    for (const m of meetings) {
      if (!m.personIds.includes(person.id)) continue;
      count++;
      if (m.day <= today && (!lastSeen || m.day > lastSeen)) lastSeen = m.day;
      if (!m.span) continue;
      const end = m.span.end.getTime();
      total += end - m.span.start.getTime();
      recent += Math.max(0, end - Math.max(m.span.start.getTime(), recentFrom));
    }
    return {
      ...person,
      lastSeen,
      totalMinutes: Math.round(total / 60_000),
      recentMinutes: Math.round(recent / 60_000),
      interactionCount: count,
    };
  }
}
