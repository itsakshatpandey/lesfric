import { entryToken } from './domain/journal-render.js';
import { LookBackService } from './services/look-back.service.js';
import { createLookBackRouter } from './controllers/look-back.controller.js';
import { Router } from 'express';
import type { Connection } from '../../../shared/db/mongo.js';
import type { Tx, UnitOfWork } from '../../../shared/db/unit-of-work.js';
import { ConflictError } from '../../../shared/errors/app-error.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import type { CaptureApi } from './capture.api.js';
import { createCaptureRouter } from './controllers/capture.controller.js';
import { createRecordsRouter } from './controllers/records.controller.js';
import { createDayMarksRouter } from './controllers/day-marks.controller.js';
import type { DayMarkRepository } from './repositories/day-mark.repository.js';
import { MongoDayMarkRepository } from './repositories/mongo/mongo-day-mark.repository.js';
import { createCaptureModels } from './models/capture.models.js';
import type {
  CategoriesPort,
  EntriesPort,
  GoalsPort,
  InteractionsPort,
  PeoplePort,
} from './ports.js';
import type {
  FeelingRepository,
  FeelingTypeRepository,
  ThoughtRepository,
} from './repositories/capture.repository.js';
import {
  MongoFeelingRepository,
  MongoFeelingTypeRepository,
  MongoThoughtRepository,
} from './repositories/mongo/mongo-capture.repositories.js';
import {
  MongoEventRepository,
  MongoJournalRepository,
  MongoPlanRepository,
  MongoProgressRepository,
} from './repositories/mongo/mongo-records.repositories.js';
import type {
  EventRepository,
  JournalRepository,
  PlanRepository,
  ProgressRepository,
} from './repositories/records.repository.js';
import { CaptureService } from './services/capture.service.js';
import { DayMarksService } from './services/day-marks.service.js';
import { RecordsService } from './services/records.service.js';

export type { CaptureApi, FeelingInfo } from './capture.api.js';
export type {
  CategoriesPort,
  EntriesPort,
  GoalsPort,
  InteractionsPort,
  PeoplePort,
} from './ports.js';

/**
 * Capture's persistence, plus what it does for Commit and Chronicle when a goal or a category
 * is deleted. It is built before them, and Capture's services after them.
 */
export interface CaptureStore {
  types: FeelingTypeRepository;
  feelings: FeelingRepository;
  thoughts: ThoughtRepository;
  events: EventRepository;
  journals: JournalRepository;
  plans: PlanRepository;
  progress: ProgressRepository;
  dayMarks: DayMarkRepository;
  ports: {
    goalLinks: {
      detachGoals(userId: string, goalIds: readonly string[], tx: Tx): Promise<void>;
    };
    categoryUsage: {
      assertUnused(userId: string, categoryId: string, tx: Tx): Promise<void>;
    };
    journal: {
      append(
        userId: string,
        categoryId: string,
        date: string,
        entryId: string,
        tx: Tx,
      ): Promise<void>;
    };
  };
}

export async function createCaptureStore(
  conn: Connection,
  ids: IdGenerator,
): Promise<CaptureStore> {
  const models = createCaptureModels(conn);
  // Also creates the collections, which has to happen before the first transaction uses them.
  await Promise.all([
    models.feelingTypes.init(),
    models.feelings.init(),
    models.thoughts.init(),
    models.events.init(),
    models.journals.init(),
    models.plans.init(),
    models.progress.init(),
    models.dayMarks.init(),
  ]);
  const journals = new MongoJournalRepository(models.journals);
  const progress = new MongoProgressRepository(models.progress);
  return {
    types: new MongoFeelingTypeRepository(models.feelingTypes),
    feelings: new MongoFeelingRepository(models.feelings),
    thoughts: new MongoThoughtRepository(models.thoughts),
    events: new MongoEventRepository(models.events),
    journals,
    plans: new MongoPlanRepository(models.plans),
    progress,
    dayMarks: new MongoDayMarkRepository(models.dayMarks),
    ports: {
      journal: {
        async append(userId, categoryId, date, entryId, tx) {
          await journals.append(
            { id: ids.next(), userId, categoryId, date },
            entryToken(entryId),
            tx,
          );
        },
      },
      goalLinks: {
        detachGoals: (userId, goalIds, tx) => progress.detachGoals(userId, goalIds, tx),
      },
      categoryUsage: {
        async assertUnused(userId, categoryId, tx) {
          if (await journals.existsInCategory(userId, categoryId, tx)) {
            throw new ConflictError(
              'CATEGORY_HAS_JOURNAL',
              'This category has journal pages. Archive it instead, or delete those pages first.',
            );
          }
        },
      },
    },
  };
}

export interface CaptureDeps {
  store: CaptureStore;
  people: PeoplePort;
  interactions: InteractionsPort;
  goals: GoalsPort;
  categories: CategoriesPort;
  entries: EntriesPort;
  uow: UnitOfWork;
  ids: IdGenerator;
  clock: Clock;
}

export function createCaptureModule({
  store,
  people,
  interactions,
  goals,
  categories,
  entries,
  uow,
  ids,
  clock,
}: CaptureDeps): { router: Router; api: CaptureApi } {
  const { types, feelings, thoughts, events } = store;
  const router = Router();
  router.use(
    createCaptureRouter(
      new CaptureService(types, feelings, thoughts, events, people, interactions, ids, clock),
    ),
  );
  router.use(
    createRecordsRouter(
      new RecordsService(
        events,
        store.journals,
        store.plans,
        store.progress,
        feelings,
        thoughts,
        categories,
        goals,
        entries,
        uow,
        ids,
        clock,
      ),
    ),
  );

  router.use(createDayMarksRouter(new DayMarksService(store.dayMarks, ids)));

  router.use(
    createLookBackRouter(
      new LookBackService(types, feelings, events, store.plans, store.progress, clock),
    ),
  );

  return {
    router,
    api: {
      async listFeelings(userId, range) {
        const [all, known] = await Promise.all([
          feelings.list(userId, range ?? {}),
          types.list(userId),
        ]);
        const tones = new Map(known.map((t) => [t.id, t.tone]));
        return all.map((f) => ({
          at: f.at,
          tone: tones.get(f.feelingTypeId) ?? 0,
          personIds: f.personIds,
        }));
      },
      async listThoughts(userId, range) {
        const all = await thoughts.list(userId, range ?? {});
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
