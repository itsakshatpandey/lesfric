import type { Router } from 'express';
import type { Connection } from '../../shared/db/mongo.js';
import type { IdGenerator } from '../../shared/ids/id-generator.js';
import type { Logger } from '../../shared/logger.js';
import type { Clock } from '../../shared/time/clock.js';
import { createCollectRouter } from './controllers/collect.controller.js';
import { createCollectModels } from './models/collect.models.js';
import type { ChroniclePort, ConnectPort } from './ports.js';
import { MongoCollectRepository } from './repositories/mongo/mongo-collect.repository.js';
import { CollectService } from './services/collect.service.js';

export type { ChroniclePort, ConnectPort } from './ports.js';

export interface CollectModuleDeps {
  conn: Connection;
  ids: IdGenerator;
  clock: Clock;
  chronicle: ChroniclePort;
  connect: ConnectPort;
  logger: Logger;
}

/** Automatic time tracking: device logs in, reviewed drafts out to Chronicle. */
export async function createCollectModule({
  conn,
  ids,
  clock,
  chronicle,
  connect,
  logger,
}: CollectModuleDeps): Promise<{
  router: Router;
  distraction: CollectService['distraction'];
}> {
  const models = createCollectModels(conn);
  const {
    events,
    devices,
    rules,
    decisions,
    settings,
    marks,
    tracks,
    distractions,
    revisions,
    days,
  } = models;
  await Promise.all([
    events.init(),
    devices.init(),
    rules.init(),
    decisions.init(),
    settings.init(),
    marks.init(),
    tracks.init(),
    distractions.init(),
    revisions.init(),
    days.init(),
  ]);
  const service = new CollectService(
    new MongoCollectRepository(models),
    chronicle,
    connect,
    ids,
    clock,
    // Cloud Run's name for what was deployed; elsewhere, this run of the server.
    process.env['K_REVISION'] ?? ids.next(),
    logger,
  );
  return {
    router: createCollectRouter(service),
    distraction: (ctx, from, to) => service.distraction(ctx, from, to),
  };
}
