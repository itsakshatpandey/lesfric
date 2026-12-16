import type { HealthResponse } from '@lesfric/contracts';
import { Router } from 'express';

export function createHealthRouter(isDbUp: () => Promise<boolean>): Router {
  const router = Router();
  router.get('/health', async (_req, res) => {
    const up = await isDbUp();
    const body: HealthResponse = up
      ? { status: 'ok', db: 'up' }
      : { status: 'degraded', db: 'down' };
    res.status(up ? 200 : 503).json(body);
  });
  return router;
}
