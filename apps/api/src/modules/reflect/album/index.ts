import { resolve } from 'node:path';
import type { PhotoResponse } from '@lesfric/contracts';
import {
  PhotoDayParamsSchema,
  PhotoIdParamsSchema,
  PhotoQuerySchema,
  PhotoUploadQuerySchema,
} from '@lesfric/contracts';
import express, { Router } from 'express';
import type { Connection } from '../../../shared/db/mongo.js';
import { NotFoundError, ValidationError } from '../../../shared/errors/app-error.js';
import { DiskFileStore } from '../../../shared/files/file-store.js';
import { requireCtx, type RequestContext } from '../../../shared/http/request-context.js';
import { parseParams, parseQuery } from '../../../shared/http/validate.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import { MongoPhotoRepository } from './repositories/mongo/mongo-photo.repository.js';
import { PhotoService, type OfPerson, type OnDay, type Targets } from './services/photo.service.js';
import type { Photo } from './domain/types.js';

const MAX_PHOTO = 20 * 1024 * 1024;

export interface AlbumDeps {
  conn: Connection;
  ids: IdGenerator;
  /** Where the picture files are kept. */
  dir: string;
  /** How to tell whether the thing a picture belongs to is there. A day always is. */
  targets: Targets;
  onDay: OnDay;
  ofPerson: OfPerson;
  clock: Clock;
}

const response = (p: Photo): PhotoResponse => ({
  id: p.id,
  kind: p.kind,
  targetId: p.targetId,
  createdAt: p.createdAt.toISOString(),
});

/** Pictures attached to a day, a person, an interaction, a goal or an event. */
export async function createAlbumModule({
  conn,
  ids,
  dir,
  targets,
  onDay,
  ofPerson,
  clock,
}: AlbumDeps): Promise<{
  router: Router;
  /** Removes the pictures of things that no longer exist. */
  prune(ctx: RequestContext): Promise<void>;
}> {
  const repository = await MongoPhotoRepository.create(conn);
  const files = new DiskFileStore(resolve(dir));
  const photos = new PhotoService(repository, files, targets, onDay, ofPerson, ids, clock);
  const router = Router();

  router.get('/photos', async (req, res) => {
    const target = parseQuery(PhotoQuerySchema, req);
    res.json((await photos.list(requireCtx(req), target)).map(response));
  });
  router.get('/days/:date', async (req, res) => {
    const { date } = parseParams(PhotoDayParamsSchema, req);
    res.json((await photos.day(requireCtx(req), date)).map(response));
  });
  router.post('/photos', express.raw({ type: 'image/*', limit: MAX_PHOTO }), async (req, res) => {
    const { date, ...target } = parseQuery(PhotoUploadQuerySchema, req);
    const bytes: unknown = req.body;
    if (!Buffer.isBuffer(bytes)) throw new ValidationError('Send the picture as the body');
    res.status(201).json(response(await photos.add(requireCtx(req), target, date, bytes)));
  });
  router.get('/photos/:id/file', async (req, res) => {
    const { id } = parseParams(PhotoIdParamsSchema, req);
    const file = await photos.file(requireCtx(req), id);
    if (!file) throw new NotFoundError('Picture', id);
    res
      .set('X-Content-Type-Options', 'nosniff')
      // A picture never changes under its id, so a browser need not ask for it twice.
      .set('Cache-Control', 'private, max-age=31536000, immutable')
      .type(file.mimeType)
      .send(Buffer.from(file.bytes));
  });
  router.delete('/photos/:id', async (req, res) => {
    await photos.delete(requireCtx(req), parseParams(PhotoIdParamsSchema, req).id);
    res.status(204).end();
  });

  return { router, prune: (ctx) => photos.prune(ctx) };
}
