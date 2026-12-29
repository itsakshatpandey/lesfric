import { Router } from 'express';
import type { Job } from '../../shared/scheduler/scheduler.js';
import { NotFoundError } from '../../shared/errors/app-error.js';
import { addDays, startOfDayInZone } from '../../shared/time/dates.js';
import type { RequestContext } from '../../shared/http/request-context.js';
import { createAlbumModule } from './album/index.js';
import { createCaptureModule, createCaptureStore } from './capture/index.js';
import {
  createChronicleModule,
  createChronicleStore,
  type ChronicleApi,
} from './chronicle/index.js';
import { createCommitModule, type CommitDeps } from './commit/index.js';
import { createConnectModule, createConnectStore } from './connect/index.js';
import { createReviewModule } from './review/index.js';
import type { StatsData } from '../stats/index.js';

export interface ReflectModule {
  router: Router;
  jobs: Job[];
  chronicle: ChronicleApi;
  connect: ReturnType<typeof createConnectModule>['interactions'];
  /** Everything Reflect holds that statistics are computed from. */
  statsData(ctx: RequestContext): Promise<StatsData>;
}

/** Builds each Reflect submodule and mounts it under its own path. */
export async function createReflectModule(
  deps: CommitDeps & { albumDir: string },
): Promise<ReflectModule> {
  const connectStore = await createConnectStore(deps.conn);
  const { people } = connectStore.ports;
  const captureStore = await createCaptureStore(deps.conn, deps.ids);
  const store = await createChronicleStore(deps.conn);
  const commit = await createCommitModule(deps, {
    ...store.ports,
    goalLinks: captureStore.ports.goalLinks,
  });
  const chronicle = createChronicleModule({
    ...deps,
    store,
    people,
    mediums: connectStore.ports.mediums,
    commit: commit.api,
    categoryUsage: captureStore.ports.categoryUsage,
    journal: captureStore.ports.journal,
  });
  /** An interaction is either a standalone one, or a time entry with people on it. */
  const interactions = {
    async assertExist(ctx: RequestContext, ids: readonly string[]) {
      const standalone = await connectStore.ports.interactions.idsAmong(ctx.userId, ids);
      const rest = ids.filter((id) => !standalone.includes(id));
      const tracked = await chronicle.api.findEntries(ctx, rest);
      if (tracked.length !== rest.length) throw new NotFoundError('Interaction');
    },
  };
  /** Journal pages say who an entry was with. */
  const withNames = async <T extends { personIds: string[] }>(
    ctx: RequestContext,
    entries: T[],
  ) => {
    if (!entries.some((e) => e.personIds.length > 0)) {
      return entries.map((e) => ({ ...e, people: [] as string[] }));
    }
    const all = await connectStore.people.list(ctx.userId);
    const names = new Map(all.map((p) => [p.id, p.name]));
    return entries.map((e) => ({ ...e, people: e.personIds.flatMap((id) => names.get(id) ?? []) }));
  };
  const capture = createCaptureModule({
    ...deps,
    store: captureStore,
    people,
    interactions,
    goals: { assertExist: (userId, goalIds) => commit.api.assertGoalsExist(userId, goalIds) },
    entries: {
      find: async (ctx, ids) => withNames(ctx, await chronicle.api.findEntries(ctx, ids)),
      async journaled(ctx, between) {
        const categories = await chronicle.api.categories(ctx);
        const auto = new Set(categories.filter((c) => c.autoJournal).map((c) => c.id));
        if (auto.size === 0) return [];
        const entries = await withNames(ctx, await chronicle.api.listEntries(ctx, between));
        return entries.flatMap(({ categoryIds, ...e }) =>
          categoryIds.filter((id) => auto.has(id)).map((categoryId) => ({ ...e, categoryId })),
        );
      },
    },
    categories: {
      async assertExists(ctx, categoryId) {
        const known = await chronicle.api.categories(ctx);
        if (!known.some((c) => c.id === categoryId))
          throw new NotFoundError('Category', categoryId);
      },
    },
  });
  const connect = createConnectModule({
    ...deps,
    store: connectStore,
    chronicle: chronicle.api,
    capture: capture.api,
  });
  /** True if `check` passes, false if what it looked for isn't there. */
  const found = async (check: () => Promise<unknown>) => {
    try {
      await check();
      return true;
    } catch (err) {
      if (err instanceof NotFoundError) return false;
      throw err;
    }
  };
  const album = await createAlbumModule({
    ...deps,
    dir: deps.albumDir,
    async onDay(ctx, date) {
      const from = startOfDayInZone(date, ctx.timezone);
      const to = startOfDayInZone(addDays(date, 1), ctx.timezone);
      const starts = (d: Date) => d >= from && d < to;
      const [standalone, entries, events] = await Promise.all([
        connectStore.interactions.list(ctx.userId, {
          range: { from, to, fromDate: date, toDate: date },
        }),
        chronicle.api.listEntries(ctx, { from, to }),
        captureStore.events.list(ctx.userId, { from, to }),
      ]);
      return [
        ...[
          ...standalone.filter((i) => (i.start ? starts(i.start) : i.date === date)),
          ...entries.filter((e) => starts(e.start)),
        ].map((i) => ({ kind: 'interaction' as const, targetId: i.id })),
        ...events
          .filter((e) => starts(e.at))
          .map((e) => ({ kind: 'event' as const, targetId: e.id })),
      ];
    },
    async ofPerson(ctx, personId) {
      const [standalone, entries] = await Promise.all([
        connectStore.interactions.list(ctx.userId, { personId }),
        chronicle.api.listEntries(ctx, { withPerson: personId }),
      ]);
      return [...standalone, ...entries].map((i) => ({
        kind: 'interaction' as const,
        targetId: i.id,
      }));
    },
    targets: {
      person: (ctx, id) => found(() => people.assertExist(ctx.userId, [id])),
      interaction: (ctx, id) => found(() => interactions.assertExist(ctx, [id])),
      goal: (ctx, id) => found(() => commit.api.assertGoalsExist(ctx.userId, [id])),
      event: async (ctx, id) => (await captureStore.events.countByIds(ctx.userId, [id])) === 1,
    },
  });

  const review = await createReviewModule({
    ...deps,
    commit: {
      outline: (userId) => commit.api.outline(userId),
      assertGoalsExist: (userId, ids) => commit.api.assertGoalsExist(userId, ids),
      openTasks: async (userId) =>
        (await commit.api.history(userId)).tasks.filter(
          (t) => t.status !== 'completed' && t.status !== 'cancelled',
        ),
    },
    chronicle: chronicle.api,
    connect: {
      people: (userId) => connectStore.people.list(userId),
      interactions: (userId) => connectStore.interactions.list(userId, {}),
    },
  });

  const router = Router();
  // Whatever was deleted, its pictures go too. Checked afterwards, so no module has to know.
  router.use((req, res, next) => {
    if (req.method === 'DELETE' && !req.path.startsWith('/album/')) {
      res.on('finish', () => {
        if (res.statusCode >= 300 || !req.ctx) return;
        album.prune(req.ctx).catch((err: unknown) => {
          deps.logger.error({ err }, 'removing orphaned pictures failed');
        });
      });
    }
    next();
  });
  router.use('/album', album.router);
  router.use('/commit', commit.router);
  router.use('/chronicle', chronicle.router);
  router.use('/capture', capture.router);
  router.use('/connect', connect.router);
  router.use('/review', review.router);
  return {
    router,
    jobs: [...commit.jobs],
    chronicle: chronicle.api,
    connect: connect.interactions,
    async statsData(ctx) {
      const user = ctx.userId;
      const [
        types,
        feelings,
        thoughts,
        events,
        progress,
        people,
        mediums,
        interactionList,
        entries,
        categories,
        goals,
        history,
      ] = await Promise.all([
        captureStore.types.list(user),
        captureStore.feelings.list(user, {}),
        captureStore.thoughts.list(user, {}),
        captureStore.events.list(user),
        captureStore.progress.list(user, {}),
        connectStore.people.list(user),
        connectStore.mediums.list(user),
        connectStore.interactions.list(user, {}),
        chronicle.api.listEntries(ctx, {}),
        chronicle.api.categories(ctx),
        commit.api.outline(user),
        commit.api.history(user),
      ]);
      const type = new Map(types.map((t) => [t.id, t]));
      return {
        feelings: feelings.flatMap((f) => {
          const t = type.get(f.feelingTypeId);
          if (!t) return [];
          const { at, moment, untimed, personIds, interactionIds } = f;
          return [{ at, moment, untimed, personIds, interactionIds, tone: t.tone, name: t.name }];
        }),
        thoughts,
        events,
        progress,
        people,
        mediums,
        interactions: interactionList,
        entries,
        categories,
        goals,
        tasks: history.tasks,
        scheduled: history.scheduled,
      };
    },
  };
}
