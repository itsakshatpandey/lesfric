import type { Router } from 'express';
import type { Connection } from '../../../shared/db/mongo.js';
import type { UnitOfWork } from '../../../shared/db/unit-of-work.js';
import { ConflictError, NotFoundError } from '../../../shared/errors/app-error.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import type { CategoryPort, CommitApi, TimeTrackingPort } from '../commit/index.js';
import { CategoryController } from './controllers/category.controller.js';
import { EntryController } from './controllers/entry.controller.js';
import { createCategoryModel } from './models/category.model.js';
import { InsightController } from './controllers/insight.controller.js';
import { createOverlapUndoModel } from './models/overlap-undo.model.js';
import { createTimeEntryModel } from './models/time-entry.model.js';
import { MongoOverlapUndoRepository } from './repositories/mongo/mongo-overlap-undo.repository.js';
import type { OverlapUndoRepository } from './repositories/overlap-undo.repository.js';
import { OverlapService } from './services/overlap.service.js';
import { StatsService } from './services/stats.service.js';
import type { CategoryRepository } from './repositories/category.repository.js';
import type { EntryRepository } from './repositories/entry.repository.js';
import { MongoCategoryRepository } from './repositories/mongo/mongo-category.repository.js';
import { MongoEntryRepository } from './repositories/mongo/mongo-entry.repository.js';
import { createChronicleRouter } from './routes.js';
import { CategoryService } from './services/category.service.js';
import { EntryService } from './services/entry.service.js';
import { ChroniclePublicApi } from './services/public-api.service.js';
import type { ChronicleApi } from './chronicle.api.js';
import type { CategoryUsagePort, JournalPort, MediumPort, PeoplePort } from './ports.js';

export type { ChronicleApi, EntryInfo, CategoryInfo } from './chronicle.api.js';
export { isWithPeople } from './domain/with-people.js';
export type { CategoryUsagePort, JournalPort, MediumPort, PeoplePort } from './ports.js';

/**
 * Chronicle's persistence, plus the ports it implements for Commit. It is built before
 * Commit, because Commit needs the ports and Chronicle's services need Commit's API.
 */
export interface ChronicleStore {
  categories: CategoryRepository;
  entries: EntryRepository;
  undos: OverlapUndoRepository;
  ports: { categories: CategoryPort; timeTracking: TimeTrackingPort };
}

export async function createChronicleStore(conn: Connection): Promise<ChronicleStore> {
  const categoryModel = createCategoryModel(conn);
  const entryModel = createTimeEntryModel(conn);
  // Also creates the collections, which has to happen before the first transaction uses them.
  const undoModel = createOverlapUndoModel(conn);
  await Promise.all([categoryModel.init(), entryModel.init(), undoModel.init()]);
  const undos = new MongoOverlapUndoRepository(undoModel);

  const categories = new MongoCategoryRepository(categoryModel);
  const entries = new MongoEntryRepository(entryModel);
  return {
    categories,
    entries,
    undos,
    ports: {
      categories: {
        async assertUsable(userId, categoryId, tx) {
          const category = await categories.findById(userId, categoryId, tx);
          if (!category) throw new NotFoundError('Category', categoryId);
          if (category.archivedAt) {
            throw new ConflictError('CATEGORY_ARCHIVED', 'That category is archived');
          }
        },
      },
      timeTracking: {
        async detachTasks(userId, tasks, tx) {
          // One after another: operations in a transaction share a session.
          for (const task of tasks) await entries.detachTask(userId, task, tx);
        },
      },
    },
  };
}

export interface ChronicleDeps {
  store: ChronicleStore;
  commit: CommitApi;
  people: PeoplePort;
  mediums: MediumPort;
  categoryUsage: CategoryUsagePort;
  journal: JournalPort;
  uow: UnitOfWork;
  ids: IdGenerator;
  clock: Clock;
}

export function createChronicleModule(deps: ChronicleDeps): {
  router: Router;
  api: ChronicleApi;
} {
  const { store, commit, people, mediums, categoryUsage, journal, uow, ids, clock } = deps;
  const categories = new CategoryService(
    store.categories,
    store.entries,
    commit,
    categoryUsage,
    uow,
    ids,
    clock,
  );
  const entries = new EntryService(
    store.entries,
    store.categories,
    commit,
    people,
    mediums,
    journal,
    uow,
    ids,
    clock,
  );
  return {
    api: new ChroniclePublicApi(
      store.entries,
      store.categories,
      commit,
      ids,
      clock,
      entries,
      new OverlapService(store.entries, store.undos, commit, uow, ids, clock),
    ),
    router: createChronicleRouter({
      categories: new CategoryController(categories),
      entries: new EntryController(entries),
      insights: new InsightController(
        new OverlapService(store.entries, store.undos, commit, uow, ids, clock),
        new StatsService(store.entries, commit, clock),
      ),
    }),
  };
}
