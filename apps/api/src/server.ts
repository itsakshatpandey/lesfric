import { compose } from './composition-root.js';
import { loadConfig } from './config/env.js';

function fail(err: unknown): never {
  process.stderr.write(`${err instanceof Error ? (err.stack ?? err.message) : String(err)}\n`);
  process.exit(1);
}

try {
  const config = loadConfig();
  const { app, logger, scheduler, shutdown } = await compose(config);
  const server = app.listen(config.PORT, (err?: Error) => {
    if (err) fail(err);
    logger.info({ port: config.PORT }, 'listening');
    scheduler.start();
  });

  const stop = (signal: string) => {
    logger.info({ signal }, 'shutting down');
    server.close(() => {
      shutdown().then(() => process.exit(0), fail);
    });
    server.closeIdleConnections();
  };
  process.once('SIGINT', () => {
    stop('SIGINT');
  });
  process.once('SIGTERM', () => {
    stop('SIGTERM');
  });
} catch (err) {
  fail(err);
}
