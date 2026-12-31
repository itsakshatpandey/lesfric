import compression from 'compression';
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
import { createWebRouter } from './shared/http/web.js';
import type { IdGenerator } from './shared/ids/id-generator.js';
import type { Logger } from './shared/logger.js';

interface AppDeps {
  config: Config;
  logger: Logger;
  ids: IdGenerator;
  /** Mounted under /api/v1, in order. */
  routers: Router[];
  /** Told of every request that may have saved something. */
  onWrite: (userId: string) => void;
  errorMiddleware: ErrorRequestHandler;
}

export function createApp({
  config,
  logger,
  ids,
  routers,
  onWrite,
  errorMiddleware,
}: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY_HOPS);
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
  app.use(compression());
  // Record takes whole chats and notes. A body parsed here is left alone by the next parser.
  app.use('/api/v1/record', express.json({ limit: '5mb' }));
  // Devices upload their logs in batches.
  app.use('/api/v1/collect', express.json({ limit: '2mb' }));
  // Resumes, pasted job descriptions and alert mails.
  app.use('/api/v1/reach', express.json({ limit: '1mb' }));
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/v1', createBatchRouter());
  app.use('/api/v1', (req, res, next) => {
    // Devices upload every few minutes, and only their own logs, so that leaves the rest as it was.
    const reads = req.method === 'GET' || req.method === 'HEAD' || req.path === '/collect/events';
    if (!reads) {
      res.on('close', () => {
        if (req.ctx) onWrite(req.ctx.userId);
      });
    }
    next();
  });
  for (const router of routers) app.use('/api/v1', router);
  if (config.WEB_DIR) app.use(createWebRouter(config.WEB_DIR));
  app.use(notFound);
  app.use(errorMiddleware);
  return app;
}
