import type { Router } from 'express';
import type { Config } from '../../../config/env.js';
import type { Connection } from '../../../shared/db/mongo.js';
import type { UnitOfWork } from '../../../shared/db/unit-of-work.js';
import type { EventBus } from '../../../shared/events/event-bus.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Job } from '../../../shared/scheduler/scheduler.js';
import type { Logger } from '../../../shared/logger.js';
import type { Clock } from '../../../shared/time/clock.js';
import type { CommitApi, GoalScope, TaskInfo } from './commit.api.js';
import type { CategoryPort } from './ports/category.port.js';
import type { DetachedTask, TimeTrackingPort } from './ports/time-tracking.port.js';
import { PublicApiService } from './services/public-api.service.js';
import { CompletionController } from './controllers/completion.controller.js';
import { GoalController } from './controllers/goal.controller.js';
import { AutoPauseJob } from './jobs/auto-pause.job.js';
import { TaskController } from './controllers/task.controller.js';
import { createGoalModel } from './models/goal.model.js';
import { createTaskCompletionModel } from './models/task-completion.model.js';
import { createTaskModel } from './models/task.model.js';
import { MongoGoalRepository } from './repositories/mongo/mongo-goal.repository.js';
import { MongoTaskCompletionRepository } from './repositories/mongo/mongo-task-completion.repository.js';
import { MongoTaskRepository } from './repositories/mongo/mongo-task.repository.js';
import { createCommitRouter } from './routes.js';
import { ActivityService } from './services/activity.service.js';
import { CompletionService } from './services/completion.service.js';
import { DeadlineService } from './services/deadline.service.js';
import { GoalService } from './services/goal.service.js';
import { TaskService } from './services/task.service.js';
import { ViewResolver } from './services/view-resolver.js';

export type { CategoryPort, CommitApi, DetachedTask, GoalScope, TaskInfo, TimeTrackingPort };

export interface CommitPorts {
  categories: CategoryPort;
  timeTracking: TimeTrackingPort;
}

export interface CommitDeps {
  conn: Connection;
  uow: UnitOfWork;
  events: EventBus;
  ids: IdGenerator;
  clock: Clock;
  logger: Logger;
  config: Pick<Config, 'NODE_ENV' | 'AUTO_PAUSE_INTERVAL_MINUTES'>;
}

export async function createCommitModule(
  { conn, uow, events, ids, clock, logger, config }: CommitDeps,
  ports: CommitPorts,
): Promise<{
  router: Router;
  api: CommitApi;
  jobs: Job[];
}> {
  const goalModel = createGoalModel(conn);
  const taskModel = createTaskModel(conn);
  const completionModel = createTaskCompletionModel(conn);
  // Also creates the collections, which has to happen before the first transaction uses them.
  await Promise.all([goalModel.init(), taskModel.init(), completionModel.init()]);

  const goalRepo = new MongoGoalRepository(goalModel);
  const taskRepo = new MongoTaskRepository(taskModel);
  const completionRepo = new MongoTaskCompletionRepository(completionModel);

  const views = new ViewResolver(goalRepo, completionRepo, clock);
  const deadlines = new DeadlineService(goalRepo, taskRepo);
  const goals = new GoalService(
    goalRepo,
    taskRepo,
    completionRepo,
    deadlines,
    views,
    uow,
    events,
    ids,
    clock,
    ports.categories,
    ports.timeTracking,
  );

  const activity = new ActivityService(goalRepo, taskRepo, logger);
  const tasks = new TaskService(
    taskRepo,
    goalRepo,
    completionRepo,
    deadlines,
    activity,
    views,
    uow,
    events,
    ids,
    clock,
    ports.timeTracking,
  );

  const completions = new CompletionService(taskRepo, completionRepo, activity, uow, ids, clock);

  const autoPause = new AutoPauseJob(
    goalRepo,
    clock,
    logger,
    config.AUTO_PAUSE_INTERVAL_MINUTES * 60_000,
  );

  return {
    router: createCommitRouter({
      runAutoPause: config.NODE_ENV === 'development' ? () => autoPause.run() : undefined,
      goals: new GoalController(goals),
      tasks: new TaskController(tasks),
      completions: new CompletionController(completions),
    }),
    api: new PublicApiService(goalRepo, taskRepo, completionRepo, activity, ids),
    jobs: [autoPause],
  };
}
