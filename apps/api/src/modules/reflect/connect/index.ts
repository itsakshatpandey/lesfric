import type { Router } from 'express';
import type { Connection } from '../../../shared/db/mongo.js';
import type { Tx, UnitOfWork } from '../../../shared/db/unit-of-work.js';
import { NotFoundError } from '../../../shared/errors/app-error.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import type { CaptureApi } from '../capture/index.js';
import type { ChronicleApi } from '../chronicle/index.js';
import { createConnectRouter } from './controllers/connect.controller.js';
import { createConnectModels } from './models/connect.models.js';
import type {
  InteractionRepository,
  MediumRepository,
  PersonRepository,
  TemplateRepository,
} from './repositories/connect.repository.js';
import {
  MongoInteractionRepository,
  MongoMediumRepository,
  MongoPersonRepository,
  MongoTemplateRepository,
} from './repositories/mongo/mongo-connect.repositories.js';
import { BuiltInMediumSchema } from '@lesfric/contracts';
import { InteractionService } from './services/interaction.service.js';
import { MediumService } from './services/medium.service.js';
import { MeetingSource } from './services/meetings.js';
import { PeopleService } from './services/people.service.js';
import { ConnectStatsService } from './services/stats.service.js';

/**
 * Connect's persistence, plus the port it implements for Chronicle and Capture. It is built
 * before them, because they need the port and Connect's services need their APIs.
 */
export interface ConnectStore {
  people: PersonRepository;
  interactions: InteractionRepository;
  templates: TemplateRepository;
  mediums: MediumRepository;
  ports: {
    mediums: {
      /** Throws `NotFoundError` for an id that isn't one of the user's mediums. */
      assertExists(userId: string, medium: string | null | undefined, tx?: Tx): Promise<void>;
    };
    people: {
      assertExist(userId: string, personIds: readonly string[], tx?: Tx): Promise<void>;
    };
    interactions: {
      idsAmong(userId: string, ids: readonly string[]): Promise<string[]>;
    };
  };
}

export async function createConnectStore(conn: Connection): Promise<ConnectStore> {
  const models = createConnectModels(conn);
  // Also creates the collections, which has to happen before the first transaction uses them.
  await Promise.all([
    models.people.init(),
    models.interactions.init(),
    models.templates.init(),
    models.mediums.init(),
  ]);
  const people = new MongoPersonRepository(models.people);
  const interactions = new MongoInteractionRepository(models.interactions);
  const mediums = new MongoMediumRepository(models.mediums);
  const builtIn = new Set<string>(BuiltInMediumSchema.options);
  return {
    people,
    interactions,
    mediums,
    templates: new MongoTemplateRepository(models.templates),
    ports: {
      mediums: {
        async assertExists(userId, medium, tx) {
          if (!medium || builtIn.has(medium)) return;
          if (!(await mediums.exists(userId, medium, tx))) {
            throw new NotFoundError('Medium', medium);
          }
        },
      },
      people: {
        async assertExist(userId, personIds, tx) {
          if ((await people.countByIds(userId, personIds, tx)) !== personIds.length) {
            throw new NotFoundError('Person');
          }
        },
      },
      interactions: {
        idsAmong: (userId, ids) => interactions.idsAmong(userId, ids),
      },
    },
  };
}

export interface ConnectDeps {
  store: ConnectStore;
  chronicle: ChronicleApi;
  capture: CaptureApi;
  uow: UnitOfWork;
  ids: IdGenerator;
  clock: Clock;
}

export function createConnectModule({ store, chronicle, capture, uow, ids, clock }: ConnectDeps): {
  router: Router;
  interactions: Pick<InteractionService, 'create'>;
} {
  const interactions = new InteractionService(
    store.interactions,
    store.people,
    store.ports.mediums,
    chronicle,
    uow,
    ids,
    clock,
  );
  const meetings = new MeetingSource(store.interactions, chronicle, clock);
  return {
    interactions,
    router: createConnectRouter(
      new PeopleService(
        store.people,
        store.interactions,
        store.templates,
        meetings,
        chronicle,
        capture,
        uow,
        ids,
        clock,
      ),
      interactions,
      new ConnectStatsService(store.people, meetings, chronicle, capture, clock),
      new MediumService(store.mediums, ids),
    ),
  };
}
