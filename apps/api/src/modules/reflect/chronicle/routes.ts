import { Router } from 'express';
import type { CategoryController } from './controllers/category.controller.js';
import type { EntryController } from './controllers/entry.controller.js';
import type { InsightController } from './controllers/insight.controller.js';

interface Controllers {
  categories: CategoryController;
  entries: EntryController;
  insights: InsightController;
}

export function createChronicleRouter({ categories, entries, insights }: Controllers): Router {
  const router = Router();
  router.get('/categories', categories.list);
  router.post('/categories', categories.create);
  router.patch('/categories/:id', categories.patch);
  router.delete('/categories/:id', categories.remove);

  router.get('/entries', entries.list);
  router.post('/entries', entries.create);
  router.patch('/entries/:id', entries.patch);
  router.delete('/entries/:id', entries.remove);

  router.post('/entries/:id/split', entries.split);

  router.get('/timer', entries.timer);
  router.post('/timer', entries.start);
  router.post('/timer/stop', entries.stop);
  router.delete('/timer', entries.discard);

  router.post('/entries/:id/resolve-overlaps', insights.resolve);
  router.post('/overlap-undos/:id', insights.undo);
  router.get('/goals/:id/stats', insights.goalStats);
  router.get('/goals/:id/notes', insights.goalNotes);
  router.get('/task-totals', insights.taskTotals);
  return router;
}
