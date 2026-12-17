import type { Router } from 'express';
import type { Connection } from '../../../shared/db/mongo.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import type { CaptureApi } from './capture.api.js';
import { createCaptureRouter } from './controllers/capture.controller.js';
import { createCaptureModels } from './models/capture.models.js';
import type { PeoplePort } from './ports.js';
import {
  MongoFeelingRepository,
  MongoFeelingTypeRepository,
  MongoThoughtRepository,
} from './repositories/mongo/mongo-capture.repositories.js';
import { CaptureService } from './services/capture.service.js';

export type { CaptureApi, FeelingInfo } from './capture.api.js';
export type { PeoplePort } from './ports.js';

export interface CaptureDeps {
  conn: Connection;
  people: PeoplePort;
  ids: IdGenerator;
  clock: Clock;
}

export async function createCaptureModule({
  conn,
  people,
  ids,
  clock,
}: CaptureDeps): Promise<{ router: Router; api: CaptureApi }> {
  const models = createCaptureModels(conn);
  // Also creates the collections, which has to happen before the first transaction uses them.
  await Promise.all([models.feelingTypes.init(), models.feelings.init(), models.thoughts.init()]);
  const types = new MongoFeelingTypeRepository(models.feelingTypes);
  const feelings = new MongoFeelingRepository(models.feelings);
  const thoughts = new MongoThoughtRepository(models.thoughts);

  return {
    router: createCaptureRouter(new CaptureService(types, feelings, thoughts, people, ids, clock)),
    api: {
      async listFeelings(userId) {
        const [all, known] = await Promise.all([feelings.list(userId, {}), types.list(userId)]);
        const tones = new Map(known.map((t) => [t.id, t.tone]));
        return all.map((f) => ({
          at: f.at,
          tone: tones.get(f.feelingTypeId) ?? 0,
          personIds: f.personIds,
        }));
      },
      async listThoughts(userId) {
        const all = await thoughts.list(userId, {});
        return all.map(({ at, personIds }) => ({ at, personIds }));
      },
      async detachPerson(userId, personId, tx) {
        // One after another: operations in a transaction share a session.
        await feelings.detachPerson(userId, personId, tx);
        await thoughts.detachPerson(userId, personId, tx);
      },
    },
  };
}
