import type { Router } from 'express';
import type { Connection } from '../../../shared/db/mongo.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import { createReviewRouter } from './controllers/review.controller.js';
import type { ReviewChronicle, ReviewCommit, ReviewConnect } from './ports.js';
import { MongoReviewRepository } from './repositories/mongo/mongo-review.repository.js';
import { ReviewService } from './services/review.service.js';

export type { ReviewChronicle, ReviewCommit, ReviewConnect } from './ports.js';

/** Weekly targets, their reviews and reminders. */
export async function createReviewModule(deps: {
  conn: Connection;
  ids: IdGenerator;
  clock: Clock;
  commit: ReviewCommit;
  chronicle: ReviewChronicle;
  connect: ReviewConnect;
}): Promise<{ router: Router }> {
  const repo = await MongoReviewRepository.create(deps.conn);
  const service = new ReviewService(
    repo,
    deps.commit,
    deps.chronicle,
    deps.connect,
    deps.ids,
    deps.clock,
  );
  return { router: createReviewRouter(service) };
}
