import { Router, type RequestHandler } from 'express';
import type { AuthController } from './controllers/auth.controller.js';
import type { AuthRateLimiters } from './http/rate-limiters.js';

/** `authenticate` is applied per route, so unknown paths still fall through to a 404. */
export function createIdentityRouter(
  c: AuthController,
  limit: AuthRateLimiters,
  authenticate: RequestHandler,
  registrationEnabled: boolean,
): Router {
  const router = Router();
  if (registrationEnabled) router.post('/users', limit.register, c.register);
  router.get('/users/me', authenticate, c.me);
  router.patch('/users/me', authenticate, c.updateMe);
  router.put('/users/me/password', authenticate, c.changePassword);

  router.post('/sessions', limit.login, c.login);
  router.post('/sessions/refresh', limit.refresh, c.refresh);
  router.get('/sessions', authenticate, c.listSessions);
  router.delete('/sessions/current', authenticate, c.logout);
  router.delete('/sessions/:id', authenticate, c.revokeSession);
  return router;
}
