import type { Router } from 'express';
import type { Connection } from '../../../shared/db/mongo.js';
import type { UnitOfWork } from '../../../shared/db/unit-of-work.js';
import type { EventBus } from '../../../shared/events/event-bus.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Job } from '../../../shared/scheduler/scheduler.js';
import type { Clock } from '../../../shared/time/clock.js';
import type { CommitApi } from './commit.api.js';
import { GoalController } from './controllers/goal.controller.js';
import { createGoalModel } from './models/goal.model.js';
import { createTaskCompletionModel } from './models/task-completion.model.js';
import { createTaskModel } from './models/task.model.js';
import { MongoGoalRepository } from './repositories/mongo/mongo-goal.repository.js';
import { MongoTaskCompletionRepository } from './repositories/mongo/mongo-task-completion.repository.js';
import { MongoTaskRepository } from './repositories/mongo/mongo-task.repository.js';
import { createCommitRouter } from './routes.js';
import { DeadlineService } from './services/deadline.service.js';
import { GoalService } from './services/goal.service.js';
import { ViewResolver } from './services/view-resolver.js';

export type { CommitApi };

export interface CommitDeps {
  conn: Connection;
  uow: UnitOfWork;
  events: EventBus;
  ids: IdGenerator;
  clock: Clock;
}

export async function createCommitModule({ conn, uow, events, ids, clock }: CommitDeps): Promise<{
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
  );

  return {
    router: createCommitRouter({ goals: new GoalController(goals) }),
    api: {},
    jobs: [],
  };
}
