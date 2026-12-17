import { Router } from 'express';
import type { CategoryController } from './controllers/category.controller.js';
import type { EntryController } from './controllers/entry.controller.js';

interface Controllers {
  categories: CategoryController;
  entries: EntryController;
}

export function createChronicleRouter({ categories, entries }: Controllers): Router {
  const router = Router();
  router.get('/categories', categories.list);
  router.post('/categories', categories.create);
  router.patch('/categories/:id', categories.patch);
  router.delete('/categories/:id', categories.remove);

  router.get('/entries', entries.list);
  router.post('/entries', entries.create);
  router.patch('/entries/:id', entries.patch);
  router.delete('/entries/:id', entries.remove);

  router.get('/timer', entries.timer);
  router.post('/timer', entries.start);
  router.post('/timer/stop', entries.stop);
  router.delete('/timer', entries.discard);
  return router;
}
