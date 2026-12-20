import { Router } from 'express';
import type { Job } from '../../shared/scheduler/scheduler.js';
import { NotFoundError } from '../../shared/errors/app-error.js';
import { createCaptureModule, createCaptureStore } from './capture/index.js';
import { createChronicleModule, createChronicleStore } from './chronicle/index.js';
import { createCommitModule, type CommitDeps } from './commit/index.js';
import { createConnectModule, createConnectStore } from './connect/index.js';

export interface ReflectModule {
  router: Router;
  jobs: Job[];
}

/** Builds each Reflect submodule and mounts it under its own path. */
export async function createReflectModule(deps: CommitDeps): Promise<ReflectModule> {
  const connectStore = await createConnectStore(deps.conn);
  const { people } = connectStore.ports;
  const captureStore = await createCaptureStore(deps.conn);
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
  });
  const capture = createCaptureModule({
    ...deps,
    store: captureStore,
    people,
    interactions: {
      async assertExist(ctx, ids) {
        const standalone = await connectStore.ports.interactions.idsAmong(ctx.userId, ids);
        const rest = ids.filter((id) => !standalone.includes(id));
        const tracked = await chronicle.api.findEntries(ctx, rest);
        if (tracked.length !== rest.length) throw new NotFoundError('Interaction');
      },
    },
    goals: { assertExist: (userId, goalIds) => commit.api.assertGoalsExist(userId, goalIds) },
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
  const router = Router();
  router.use('/commit', commit.router);
  router.use('/chronicle', chronicle.router);
  router.use('/capture', capture.router);
  router.use('/connect', connect.router);
  return { router, jobs: [...commit.jobs] };
}
