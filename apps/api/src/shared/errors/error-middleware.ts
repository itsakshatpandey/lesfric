import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import type { Logger } from '../logger.js';
import { AppError, ValidationError } from './app-error.js';

function normalise(err: unknown): AppError | null {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError)
    return new ValidationError('Invalid request', { issues: err.issues });
  if (typeof err === 'object' && err !== null && 'type' in err) {
    if (err.type === 'entity.parse.failed') return new ValidationError('Malformed JSON body');
    if (err.type === 'entity.too.large') return new AppError(413, 'VALIDATION', 'Body too large');
  }
  return null;
}

export function createErrorMiddleware(logger: Logger): ErrorRequestHandler {
  return (err: unknown, req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const known = normalise(err);
    if (!known) {
      logger.error({ err, requestId: req.id }, 'unhandled error');
      res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong' } });
      return;
    }
    res.status(known.status).json({
      error: { code: known.code, message: known.message, details: known.details },
    });
  };
}
