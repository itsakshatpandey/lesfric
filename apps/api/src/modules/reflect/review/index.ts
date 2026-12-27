import type { Router } from 'express';
import type { Connection } from '../../../shared/db/mongo.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import { createReviewRouter } from './controllers/review.controller.js';
import type { ReviewChronicle, ReviewCommit } from './ports.js';
import { MongoReviewRepository } from './repositories/mongo/mongo-review.repository.js';
import { ReviewService } from './services/review.service.js';

export type { ReviewChronicle, ReviewCommit } from './ports.js';

/** Weekly pace, aims, if-then plans and the decisions made from them. */
export async function createReviewModule(deps: {
  conn: Connection;
  ids: IdGenerator;
  clock: Clock;
  commit: ReviewCommit;
  chronicle: ReviewChronicle;
}): Promise<{ router: Router }> {
  const repo = await MongoReviewRepository.create(deps.conn);
  const service = new ReviewService(repo, deps.commit, deps.chronicle, deps.ids, deps.clock);
  return { router: createReviewRouter(service) };
}
