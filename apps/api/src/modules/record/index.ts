import { resolve } from 'node:path';
import type { Router } from 'express';
import type { Config } from '../../config/env.js';
import type { Connection } from '../../shared/db/mongo.js';
import type { UnitOfWork } from '../../shared/db/unit-of-work.js';
import type { IdGenerator } from '../../shared/ids/id-generator.js';
import type { Clock } from '../../shared/time/clock.js';
import { ChromePdfExporter } from './adapters/chrome-pdf.js';
import { DiskFileStore } from '../../shared/files/file-store.js';
import { createRecordRouter } from './controllers/record.controller.js';
import { createRecordModels } from './models/record.models.js';
import {
  MongoCardRepository,
  MongoJobRepository,
  MongoNoteRepository,
} from './repositories/mongo/mongo-record.repositories.js';
import { CardsService } from './services/cards.service.js';
import { JobsService } from './services/jobs.service.js';
import { NotesService } from './services/notes.service.js';

export interface RecordModuleDeps {
  conn: Connection;
  uow: UnitOfWork;
  ids: IdGenerator;
  clock: Clock;
  config: Config;
}

export async function createRecordModule({
  conn,
  uow,
  ids,
  clock,
  config,
}: RecordModuleDeps): Promise<{
  router: Router;
  /** When each note was last changed, and the goals it is about. */
  notes: (userId: string) => Promise<{ goalIds: string[]; updatedAt: Date }[]>;
}> {
  const models = createRecordModels(conn);
  // Also creates the collections, which has to happen before the first transaction uses them.
  const { notes: noteModel, versions, assets, jobs: jobModel, cards: cardModel } = models;
  await Promise.all([
    noteModel.init(),
    versions.init(),
    assets.init(),
    jobModel.init(),
    cardModel.init(),
  ]);
  const noteRepository = new MongoNoteRepository(models);
  const jobRepository = new MongoJobRepository(models);

  const root = resolve(config.RECORD_DATA_DIR);
  const notes = new NotesService(
    noteRepository,
    new DiskFileStore(root),
    new ChromePdfExporter(config.RECORD_BROWSER_CHANNEL),
    uow,
    ids,
    clock,
  );
  const cards = new CardsService(new MongoCardRepository(models), noteRepository, ids, clock);
  const jobs = new JobsService(jobRepository, noteRepository, notes, uow, ids, cards);
  return {
    router: createRecordRouter(notes, jobs, cards),
    async notes(userId) {
      const heads = await noteRepository.listHeads(userId);
      return heads
        .filter((n) => !n.isFolder)
        .map((n) => ({ goalIds: n.goalIds, updatedAt: new Date(n.updatedAt) }));
    },
  };
}
