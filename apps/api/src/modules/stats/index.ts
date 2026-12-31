import { NEW_SINCE } from '../../shared/time/new-since.js';
import {
  GoalReportQuerySchema,
  IdSchema,
  StatParamsSchema,
  StatQuerySchema,
  type StatQuery,
  type StatSection,
} from '@lesfric/contracts';
import { Router } from 'express';
import { z } from 'zod';
import { requireCtx, type RequestContext } from '../../shared/http/request-context.js';
import { parseParams, parseQuery } from '../../shared/http/validate.js';
import { perUser } from '../../shared/cache/per-user.js';
import type { Clock } from '../../shared/time/clock.js';
import { addDays, todayIn } from '../../shared/time/dates.js';
import type { DistractionDay, NoteInfo, StatsData } from './domain/data.js';
import { flowPanels, focusPanels, writtenPanel } from './domain/flow.js';
import { goalReport } from './services/goal-report.js';
import {
  captureIdeas,
  chronicleIdeas,
  collectIdeas,
  commitIdeas,
  reflectIdeas,
} from './domain/ideas.js';
import { buildModel, type Model } from './domain/model.js';
import { capturePanels } from './domain/moods.js';
import { connectPanels, personPanels, ranking } from './domain/people.js';
import {
  chroniclePanels,
  collectPanels,
  commitPanels,
  recordPanels,
  reflectPanels,
} from './domain/time.js';

export type { StatsData } from './domain/data.js';

/** Panels that set one stretch of time against an earlier one, which a single week has none of. */
const NEEDS_HISTORY = new Set([
  'month',
  'moved',
  'faces',
  'chapters',
  'started',
  'dropped',
  'steady',
  'one-line',
]);

export interface StatsSources {
  reflect(ctx: RequestContext): Promise<StatsData>;
  distraction(ctx: RequestContext, from: string, to: string): Promise<DistractionDay[]>;
  notes(userId: string): Promise<NoteInfo[]>;
}

function sinceDate(range: StatQuery['range'], today: string): string | null {
  switch (range) {
    // Looking back to before it began, there is only the older record.
    case 'new':
      return today >= NEW_SINCE ? NEW_SINCE : null;
    case 'all':
      return null;
    case 'year':
      return addDays(today, -364);
    case 'quarter':
      return addDays(today, -89);
    case 'week':
      return addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  }
}

/** Patterns across everything recorded, one set of panels for each part of the app. */
const DistractionQuery = z.object({ from: z.iso.date(), to: z.iso.date() });

export function createStatsModule({ clock, sources }: { clock: Clock; sources: StatsSources }): {
  router: Router;
  /** Says that the user has saved something, so what was loaded for them is out of date. */
  changed: (userId: string) => void;
} {
  // One screen of statistics asks for several sections, and each is made from the whole record.
  const record = perUser<StatsData>();
  const data = (ctx: RequestContext) =>
    record.get(ctx.userId, ctx.timezone, () => sources.reflect(ctx));

  async function model(ctx: RequestContext, query: StatQuery): Promise<Model> {
    const { range, min, fade, asOf } = query;
    const now = clock.now();
    const current = todayIn(ctx.timezone, clock);
    const back = asOf !== undefined && asOf < current;
    const today = back ? asOf : current;
    const since = sinceDate(range, today);
    // Noon keeps the date the same in every timezone that matters here.
    const at = back ? new Date(`${asOf}T12:00:00Z`) : now;
    return buildModel(await data(ctx), ctx.timezone, at, since, min, fade, range !== 'new');
  }

  async function panels(ctx: RequestContext, section: StatSection, query: StatQuery) {
    const m = await model(ctx, query);
    switch (section) {
      case 'ranking':
        return ranking(m);
      case 'connect':
        return [...connectPanels(m), writtenPanel(m)];
      case 'capture':
        return [...captureIdeas(m), ...capturePanels(m)];
      case 'chronicle':
        return [...flowPanels(m), ...chronicleIdeas(m), ...chroniclePanels(m)];
      case 'commit':
        return [...commitIdeas(m), ...commitPanels(m)];
      case 'reflect':
        return [...reflectIdeas(m), ...reflectPanels(m)];
      case 'focus': {
        const log = await sources.distraction(ctx, m.since ?? '2000-01-01', m.today);
        return [...focusPanels(m, log), ...collectIdeas(m, log), ...collectPanels(m, log)];
      }
      case 'record':
        return recordPanels(m, await sources.notes(ctx.userId));
    }
  }

  const router = Router();
  router.get('/distractions', async (req, res) => {
    const { from, to } = parseQuery(DistractionQuery, req);
    const days = await sources.distraction(requireCtx(req), from, to);
    const lost = new Map<string, number>();
    for (const v of days.flatMap((d) => d.visits)) {
      lost.set(v.label, (lost.get(v.label) ?? 0) + (v.end.getTime() - v.start.getTime()));
    }
    res.json(
      [...lost]
        .map(([label, ms]) => ({ label, minutes: Math.round(ms / 60_000) }))
        .filter((x) => x.minutes > 0)
        .sort((a, b) => b.minutes - a.minutes),
    );
  });
  router.get('/goal-report', async (req, res) => {
    const ctx = requireCtx(req);
    const { from, to, beforeFrom, beforeTo } = parseQuery(GoalReportQuerySchema, req);
    const all = await data(ctx);
    const current = todayIn(ctx.timezone, clock);
    // Noon keeps the date the same in every timezone that matters here.
    const over = (since: string | null, until: string) => {
      const at = until < current ? new Date(`${until}T12:00:00Z`) : clock.now();
      return buildModel(all, ctx.timezone, at, since, 1, 0, true);
    };
    const before = beforeFrom && beforeTo ? over(beforeFrom, beforeTo) : null;
    res.json(goalReport(over(from, to), before, over(null, to), from, to));
  });
  router.get('/person/:id', async (req, res) => {
    const { id } = parseParams(z.object({ id: IdSchema }), req);
    const query = parseQuery(StatQuerySchema, req);
    res.json({ panels: personPanels(await model(requireCtx(req), query), id) });
  });
  router.get('/:section', async (req, res) => {
    const { section } = parseParams(StatParamsSchema, req);
    const query = parseQuery(StatQuerySchema, req);
    const all = await panels(requireCtx(req), section, query);
    const week = query.range === 'week';
    res.json({ panels: week ? all.filter((p) => !NEEDS_HISTORY.has(p.id)) : all });
  });
  return {
    router,
    changed: (userId) => {
      record.forget(userId);
    },
  };
}
