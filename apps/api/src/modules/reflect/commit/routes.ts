import { Router } from 'express';
import type { CompletionController } from './controllers/completion.controller.js';
import type { GoalController } from './controllers/goal.controller.js';
import type { ScheduleController } from './controllers/schedule.controller.js';
import type { TaskController } from './controllers/task.controller.js';

interface Controllers {
  goals: GoalController;
  tasks: TaskController;
  completions: CompletionController;
  schedule: ScheduleController;
  /** Only provided in development. */
  runAutoPause?: (() => Promise<void>) | undefined;
}

export function createCommitRouter({
  goals,
  tasks,
  completions,
  schedule,
  runAutoPause,
}: Controllers): Router {
  const router = Router();
  router.get('/goals', goals.list);
  router.post('/goals', goals.create);
  router.patch('/goals', goals.reorder);
  router.get('/goals/:id/tree', goals.tree);
  router.get('/goals/:id', goals.get);
  router.put('/goals/:id', goals.replace);
  router.patch('/goals/:id', goals.patch);
  router.delete('/goals/:id', goals.remove);
  router.post('/goals/:id/convert-to-task', goals.convertToTask);

  router.get('/goals/:goalId/tasks', tasks.listForGoal);
  router.post('/goals/:goalId/tasks', tasks.create);
  router.patch('/goals/:goalId/tasks', tasks.reorder);

  router.get('/tasks', tasks.search);
  router.post('/tasks', tasks.createAny);
  router.patch('/tasks', tasks.bulkReassign);
  router.get('/tasks/:taskId', tasks.get);
  router.put('/tasks/:taskId', tasks.replace);
  router.patch('/tasks/:taskId', tasks.patch);
  router.delete('/tasks/:taskId', tasks.remove);
  router.post('/tasks/:taskId/convert-to-goal', tasks.convertToGoal);

  router.get('/tasks/:taskId/completions', completions.list);
  router.post('/tasks/:taskId/completions', completions.create);
  router.delete('/tasks/:taskId/completions/:date', completions.remove);

  router.get('/schedule', schedule.calendar);
  router.post('/schedule', schedule.create);
  router.patch('/schedule/:id', schedule.patch);
  router.delete('/schedule/:id', schedule.remove);

  if (runAutoPause) {
    router.post('/_dev/run-auto-pause', async (_req, res) => {
      await runAutoPause();
      res.status(204).end();
    });
  }
  return router;
}
