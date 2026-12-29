import { ReachMailSchema } from '@lesfric/contracts';
import { createHash, timingSafeEqual } from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { rateLimit } from 'express-rate-limit';
import { NotFoundError } from '../../../shared/errors/app-error.js';
import { parseBody } from '../../../shared/http/validate.js';
import type { CronService } from '../services/cron.service.js';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** For the scheduler and the mail script, which have a key and no session. */
export function createOpenRouter(deps: { key: string | undefined; cron: CronService }): Router {
  const router = Router();
  const limit = rateLimit({ windowMs: 3_600_000, limit: 30, standardHeaders: true });
  const keyed = (req: Request, _res: Response, next: NextFunction) => {
    const given = req.get('x-reach-key');
    if (!deps.key || !given || !timingSafeEqual(digest(given), digest(deps.key))) {
      // As if there were nothing here.
      throw new NotFoundError('Page');
    }
    next();
  };
  router.post('/cron', limit, keyed, async (_req, res) => {
    res.json(await deps.cron.run());
  });
  router.post('/mail', limit, keyed, async (req, res) => {
    res.json(await deps.cron.mail(parseBody(ReachMailSchema, req)));
  });
  return router;
}
