import { Router } from 'express';
import type { GoalController } from './controllers/goal.controller.js';

export function createCommitRouter({ goals }: { goals: GoalController }): Router {
  const router = Router();
  router.get('/goals', goals.list);
  router.post('/goals', goals.create);
  router.patch('/goals', goals.reorder);
  router.get('/goals/:id/tree', goals.tree);
  router.get('/goals/:id', goals.get);
  router.put('/goals/:id', goals.replace);
  router.patch('/goals/:id', goals.patch);
  router.delete('/goals/:id', goals.remove);
  return router;
}
