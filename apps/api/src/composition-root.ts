import { Router, type Express } from 'express';
import { createApp } from './app.js';
import type { Config } from './config/env.js';
import { createDocsRouter } from './docs/router.js';
import { createCollectModule } from './modules/collect/index.js';
import { createIdentityModule } from './modules/identity/index.js';
import { createRecordModule } from './modules/record/index.js';
import { createReachModule } from './modules/reach/index.js';
import { createReflectModule } from './modules/reflect/index.js';
import { createStatsModule, type StatsSources } from './modules/stats/index.js';
import { closeMongo, connectMongo, pingMongo } from './shared/db/mongo.js';
import { MongoUnitOfWork } from './shared/db/mongo-unit-of-work.js';
import { InProcessEventBus } from './shared/events/event-bus.js';
import { createErrorMiddleware } from './shared/errors/error-middleware.js';
import { createHealthRouter } from './shared/http/health.js';
import { UuidV7Generator } from './shared/ids/id-generator.js';
import { createLogger, type Logger } from './shared/logger.js';
import { Scheduler } from './shared/scheduler/scheduler.js';
import { SystemClock } from './shared/time/clock.js';

export interface Composition {
  app: Express;
  logger: Logger;
  scheduler: Scheduler;
  shutdown: () => Promise<void>;
}

/** The only place where concrete implementations are chosen and wired together. */
export async function compose(config: Config): Promise<Composition> {
  const logger = createLogger(config);
  const conn = await connectMongo(config.MONGO_URL, logger);
  const ids = new UuidV7Generator();
  const clock = new SystemClock();

  const identity = await createIdentityModule({ conn, ids, clock, config, logger });
  const uow = new MongoUnitOfWork(conn);
  const events = new InProcessEventBus(logger);
  const reflect = await createReflectModule({
    conn,
    uow,
    events,
    ids,
    clock,
    logger,
    config,
    albumDir: config.ALBUM_DATA_DIR,
  });
  const reflectRouter = Router().use('/reflect', identity.api.authenticate, reflect.router);

  const record = await createRecordModule({ conn, uow, ids, clock, config });
  const recordRouter = Router().use('/record', identity.api.authenticate, record.router);

  const reach = await createReachModule({ conn, ids, clock, config });
  const reachRouter = Router().use('/reach', identity.api.authenticate, reach.router);
  // Its key-only paths come first, or the signed-in router would turn them away.
  const reachOpenRouter = Router().use('/reach', reach.openRouter);

  const collectRouters: Router[] = [];
  let distraction: StatsSources['distraction'] = () => Promise.resolve([]);
  if (config.COLLECT_ENABLED) {
    const collect = await createCollectModule({
      conn,
      logger,
      ids,
      clock,
      chronicle: reflect.chronicle,
      connect: {
        async logInteraction(ctx, input) {
          await reflect.connect.create(ctx, input);
        },
      },
    });
    distraction = collect.distraction;
    collectRouters.push(Router().use('/collect', identity.api.authenticate, collect.router));
  }

  const stats = createStatsModule({
    clock,
    sources: { reflect: (ctx) => reflect.statsData(ctx), distraction, notes: record.notes },
  });
  const statsRouter = Router().use('/stats', identity.api.authenticate, stats.router);

  const scheduler = new Scheduler(logger, clock);
  scheduler.register(...reflect.jobs);

  const app = createApp({
    config,
    logger,
    ids,
    routers: [
      createHealthRouter(() => pingMongo(conn)),
      ...(config.DOCS_ENABLED ? [createDocsRouter()] : []),
      identity.router,
      reflectRouter,
      recordRouter,
      statsRouter,
      reachOpenRouter,
      reachRouter,
      ...collectRouters,
    ],
    onWrite: stats.changed,
    errorMiddleware: createErrorMiddleware(logger),
  });

  return {
    app,
    logger,
    scheduler,
    shutdown: async () => {
      await scheduler.stop();
      await closeMongo(conn);
    },
  };
}
