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
import { createTimeEntryModel } from './models/time-entry.model.js';
import type { CategoryRepository } from './repositories/category.repository.js';
import type { EntryRepository } from './repositories/entry.repository.js';
import { MongoCategoryRepository } from './repositories/mongo/mongo-category.repository.js';
import { MongoEntryRepository } from './repositories/mongo/mongo-entry.repository.js';
import { createChronicleRouter } from './routes.js';
import { CategoryService } from './services/category.service.js';
import { EntryService } from './services/entry.service.js';

/**
 * Chronicle's persistence, plus the ports it implements for Commit. It is built before
 * Commit, because Commit needs the ports and Chronicle's services need Commit's API.
 */
export interface ChronicleStore {
  categories: CategoryRepository;
  entries: EntryRepository;
  ports: { categories: CategoryPort; timeTracking: TimeTrackingPort };
}

export async function createChronicleStore(conn: Connection): Promise<ChronicleStore> {
  const categoryModel = createCategoryModel(conn);
  const entryModel = createTimeEntryModel(conn);
  // Also creates the collections, which has to happen before the first transaction uses them.
  await Promise.all([categoryModel.init(), entryModel.init()]);

  const categories = new MongoCategoryRepository(categoryModel);
  const entries = new MongoEntryRepository(entryModel);
  return {
    categories,
    entries,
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
  uow: UnitOfWork;
  ids: IdGenerator;
  clock: Clock;
}

export function createChronicleModule({ store, commit, uow, ids, clock }: ChronicleDeps): {
  router: Router;
} {
  const categories = new CategoryService(store.categories, store.entries, commit, uow, ids, clock);
  const entries = new EntryService(store.entries, store.categories, commit, uow, ids, clock);
  return {
    router: createChronicleRouter({
      categories: new CategoryController(categories),
      entries: new EntryController(entries),
    }),
  };
}
