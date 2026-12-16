import type { RequestHandler } from 'express';

/** What the identity module exposes to other modules. */
export interface IdentityApi {
  authenticate: RequestHandler;
}
