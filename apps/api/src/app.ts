import cors from 'cors';
import express, { type ErrorRequestHandler, type Express, type Router } from 'express';
import { pinoHttp } from 'pino-http';
import type { Config } from './config/env.js';
import { notFound } from './shared/http/not-found.js';
import { createRequestId } from './shared/http/request-id.js';
import type { IdGenerator } from './shared/ids/id-generator.js';
import type { Logger } from './shared/logger.js';

interface AppDeps {
  config: Config;
  logger: Logger;
  ids: IdGenerator;
  /** Mounted under /api/v1, in order. */
  routers: Router[];
  errorMiddleware: ErrorRequestHandler;
}

export function createApp({ config, logger, ids, routers, errorMiddleware }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', false);
  app.use(createRequestId(ids));
  app.use(
    pinoHttp({
      logger,
      // Only log what is useful; headers (and so tokens) never reach the log.
      serializers: {
        req: (req: { id: unknown; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url,
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(cors({ origin: config.CORS_ORIGIN }));
  app.use(express.json({ limit: '100kb' }));
  for (const router of routers) app.use('/api/v1', router);
  app.use(notFound);
  app.use(errorMiddleware);
  return app;
}
