import { Router } from 'express';
import type { GoalController } from './controllers/goal.controller.js';
import type { TaskController } from './controllers/task.controller.js';

interface Controllers {
  goals: GoalController;
  tasks: TaskController;
}

export function createCommitRouter({ goals, tasks }: Controllers): Router {
  const router = Router();
  router.get('/goals', goals.list);
  router.post('/goals', goals.create);
  router.patch('/goals', goals.reorder);
  router.get('/goals/:id/tree', goals.tree);
  router.get('/goals/:id', goals.get);
  router.put('/goals/:id', goals.replace);
  router.patch('/goals/:id', goals.patch);
  router.delete('/goals/:id', goals.remove);

  router.get('/goals/:goalId/tasks', tasks.listForGoal);
  router.post('/goals/:goalId/tasks', tasks.create);
  router.patch('/goals/:goalId/tasks', tasks.reorder);

  router.get('/tasks', tasks.search);
  router.patch('/tasks', tasks.bulkReassign);
  router.get('/tasks/:taskId', tasks.get);
  router.put('/tasks/:taskId', tasks.replace);
  router.patch('/tasks/:taskId', tasks.patch);
  router.delete('/tasks/:taskId', tasks.remove);
  return router;
}
