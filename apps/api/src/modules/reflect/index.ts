import { Router } from 'express';
import type { Job } from '../../shared/scheduler/scheduler.js';
import { createCommitModule, type CommitDeps } from './commit/index.js';

export interface ReflectModule {
  router: Router;
  jobs: Job[];
}

/** Builds each Reflect submodule and mounts it under its own path. */
export async function createReflectModule(deps: CommitDeps): Promise<ReflectModule> {
  const commit = await createCommitModule(deps);
  const router = Router();
  router.use('/commit', commit.router);
  return { router, jobs: [...commit.jobs] };
}
