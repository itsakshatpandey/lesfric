import { Router } from 'express';
import type { Job } from '../../shared/scheduler/scheduler.js';
import { createCaptureModule } from './capture/index.js';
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
  const store = await createChronicleStore(deps.conn);
  const commit = await createCommitModule(deps, store.ports);
  const chronicle = createChronicleModule({ ...deps, store, people, commit: commit.api });
  const capture = await createCaptureModule({ ...deps, people });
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
