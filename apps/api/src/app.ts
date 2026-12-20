import cors from 'cors';
import express, {
  type ErrorRequestHandler,
  type Express,
  type Router,
  type Response,
} from 'express';
import { pinoHttp } from 'pino-http';
import type { Config } from './config/env.js';
import { createBatchRouter, isBatchedRead } from './shared/http/batch.js';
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
      // A batch is one line that lists its reads. They log on their own only if they fail.
      customLogLevel: (req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        return isBatchedRead(req) && res.statusCode < 400 ? 'silent' : 'info';
      },
      customSuccessMessage: (_req, res) => {
        const reads = (res as Response).locals['reads'] as string[] | undefined;
        return reads ? `batch of ${String(reads.length)}: ${reads.join(' ')}` : 'request completed';
      },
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
  app.use('/api/v1', createBatchRouter());
  for (const router of routers) app.use('/api/v1', router);
  app.use(notFound);
  app.use(errorMiddleware);
  return app;
}
