import { Router } from 'express';
import type { Job } from '../../shared/scheduler/scheduler.js';
import { createChronicleModule, createChronicleStore } from './chronicle/index.js';
import { createCommitModule, type CommitDeps } from './commit/index.js';

export interface ReflectModule {
  router: Router;
  jobs: Job[];
}

/** Builds each Reflect submodule and mounts it under its own path. */
export async function createReflectModule(deps: CommitDeps): Promise<ReflectModule> {
  const store = await createChronicleStore(deps.conn);
  const commit = await createCommitModule(deps, store.ports);
  const chronicle = createChronicleModule({ ...deps, store, commit: commit.api });
  const router = Router();
  router.use('/commit', commit.router);
  router.use('/chronicle', chronicle.router);
  return { router, jobs: [...commit.jobs] };
}
