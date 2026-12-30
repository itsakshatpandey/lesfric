import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import { REACH_VERSION } from '../domain/top.js';
import type { ReachRepository } from '../repositories/reach.repository.js';
import type { CompaniesService } from './companies.service.js';
import type { JobsService } from './jobs.service.js';

/** Brings stored companies and jobs up to the present lists and rules, once per version. */
export class UpgradeService {
  constructor(
    private readonly repository: ReachRepository,
    private readonly companies: CompaniesService,
    private readonly jobs: JobsService,
    private readonly ids: IdGenerator,
  ) {}

  async run(ctx: RequestContext): Promise<void> {
    const state = await this.repository.state(ctx.userId, this.ids.next());
    if ((state.version ?? 0) >= REACH_VERSION) return;
    await this.companies.addTop(ctx);
    await this.jobs.rejudge(ctx, { skills: false });
    await this.repository.patchState(ctx.userId, { version: REACH_VERSION });
  }
}
