import type { Request } from 'express';
import { UnauthenticatedError } from '../errors/app-error.js';

export interface RequestContext {
  readonly userId: string;
  readonly sessionId: string;
  readonly timezone: string;
  readonly requestId: string;
}

export function requireCtx(req: Request): RequestContext {
  if (!req.ctx) throw new UnauthenticatedError();
  return req.ctx;
}
