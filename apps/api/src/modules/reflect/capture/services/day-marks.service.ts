import { NotFoundError } from '../../../../shared/errors/app-error.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { DayMark } from '../domain/types.js';
import type { DayMarkRepository } from '../repositories/day-mark.repository.js';

export class DayMarksService {
  constructor(
    private readonly marks: DayMarkRepository,
    private readonly ids: IdGenerator,
  ) {}

  list(ctx: RequestContext, { from, to }: { from?: string | undefined; to?: string | undefined }) {
    return this.marks.list(ctx.userId, from && to ? { from, to } : undefined);
  }

  put(ctx: RequestContext, date: string, mark: Pick<DayMark, 'title' | 'rating'>) {
    return this.marks.put(this.ids.next(), { userId: ctx.userId, date, ...mark });
  }

  async delete(ctx: RequestContext, date: string): Promise<void> {
    if (!(await this.marks.delete(ctx.userId, date))) throw new NotFoundError('Day mark');
  }
}
