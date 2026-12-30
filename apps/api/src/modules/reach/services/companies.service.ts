import type { ReachCompany, ReachCompanyInput, ReachCompanyPatch } from '@lesfric/contracts';
import { ConflictError, NotFoundError } from '../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import { cataloguePay, newStarters, type NewCompany } from '../domain/catalogue.js';
import { parseLink } from '../domain/links.js';
import { isTop, SWITCH_ON } from '../domain/top.js';
import { normaliseCompany } from '../domain/text.js';
import type { Company, Source } from '../domain/types.js';
import type { ReachRepository } from '../repositories/reach.repository.js';

/** Tries a feed before it is saved. Returns how many roles it lists. */
export type Probe = (source: Source) => Promise<number>;

export class CompaniesService {
  constructor(
    private readonly repository: ReachRepository,
    private readonly ids: IdGenerator,
    private readonly probe: Probe,
  ) {}

  async list(ctx: RequestContext): Promise<ReachCompany[]> {
    return (await this.repository.listCompanies(ctx.userId)).map(toResponse);
  }

  /** Adds the catalogue's companies that the user doesn't have. */
  async addStarters(ctx: RequestContext): Promise<number> {
    const have = await this.repository.listCompanies(ctx.userId);
    return this.repository.insertCompanies(
      ctx.userId,
      newStarters(have).map((c) => ({ ...c, id: this.ids.next() })),
    );
  }

  /** Brings in the big companies added since the catalogue was first copied. */
  async addTop(ctx: RequestContext): Promise<void> {
    const have = await this.repository.listCompanies(ctx.userId);
    await this.repository.insertCompanies(
      ctx.userId,
      newStarters(have)
        .filter((c) => isTop(c.name))
        .map((c) => ({ ...c, id: this.ids.next() })),
    );
    for (const company of have) {
      if (SWITCH_ON.includes(company.name)) {
        await this.repository.updateCompany(ctx.userId, company.id, {
          enabled: true,
          cadence: 'hourly',
        });
      }
    }
  }

  async create(
    ctx: RequestContext,
    input: ReachCompanyInput,
  ): Promise<{ company: ReachCompany; roles: number | null; message: string | null }> {
    await this.assertNameFree(ctx, input.name);
    const feed = await this.read(input.careersUrl);
    const company: NewCompany & { id: string } = {
      id: this.ids.next(),
      name: input.name,
      group: input.group,
      cadence: 'daily',
      ...cataloguePay(input.name),
      source: feed.source,
      careersUrl: input.careersUrl,
      enabled: true,
      favourite: false,
      lastCheckedAt: null,
      lastOkAt: null,
      lastError: null,
      lastTotal: null,
    };
    await this.repository.insertCompanies(ctx.userId, [company]);
    return { company: toResponse(company), roles: feed.roles, message: feed.message };
  }

  async update(ctx: RequestContext, id: string, patch: ReachCompanyPatch): Promise<ReachCompany> {
    const current = await this.repository.findCompany(ctx.userId, id);
    if (!current) throw new NotFoundError('Company', id);
    const { payLakh, careersUrl, name, ...rest } = patch;
    const set: Partial<NewCompany> = {};
    for (const [key, value] of Object.entries(rest)) {
      Object.assign(set, { [key]: value });
    }
    if (name !== undefined && name !== current.name) {
      await this.assertNameFree(ctx, name, id);
      set.name = name;
    }
    if (payLakh === null) Object.assign(set, cataloguePay(name ?? current.name));
    else if (payLakh !== undefined) {
      Object.assign(set, { payLakh, payBasis: 'yours', payNote: 'Your own figure' });
    }
    if (careersUrl !== undefined) {
      const feed = await this.read(careersUrl);
      Object.assign(set, { careersUrl, source: feed.source, lastError: null, lastTotal: null });
    }
    const updated = await this.repository.updateCompany(ctx.userId, id, set);
    if (!updated) throw new NotFoundError('Company', id);
    return toResponse(updated);
  }

  async delete(ctx: RequestContext, id: string): Promise<void> {
    if (!(await this.repository.deleteCompany(ctx.userId, id))) {
      throw new NotFoundError('Company', id);
    }
  }

  private async assertNameFree(ctx: RequestContext, name: string, except?: string) {
    const wanted = normaliseCompany(name);
    const have = await this.repository.listCompanies(ctx.userId);
    if (have.some((c) => c.id !== except && normaliseCompany(c.name) === wanted)) {
      throw new ConflictError('NAME_TAKEN', 'You already have a company with that name');
    }
  }

  private async read(careersUrl: string) {
    const link = parseLink(careersUrl);
    if (!link) {
      return {
        source: { kind: 'manual' } as Source,
        roles: null,
        message: 'No feed we can read here, so this one is a bookmark.',
      };
    }
    try {
      return { source: link.source, roles: await this.probe(link.source), message: null };
    } catch (err) {
      throw new ConflictError(
        'FEED_FAILED',
        `That feed couldn't be read: ${(err as Error).message}`,
      );
    }
  }
}

export function toResponse(c: Company): ReachCompany {
  return {
    ...c,
    lastCheckedAt: c.lastCheckedAt?.toISOString() ?? null,
    lastOkAt: c.lastOkAt?.toISOString() ?? null,
  };
}
