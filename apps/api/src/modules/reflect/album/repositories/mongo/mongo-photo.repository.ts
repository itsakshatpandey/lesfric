import type { Model } from 'mongoose';
import type { Connection } from '../../../../../shared/db/mongo.js';
import { toDomain } from '../../../../../shared/db/schema-helpers.js';
import type { Photo, PhotoTarget } from '../../domain/types.js';
import { createPhotoModel, type PhotoDoc } from '../../models/photo.model.js';
import type { PhotoRepository } from '../photo.repository.js';

export class MongoPhotoRepository implements PhotoRepository {
  private constructor(private readonly model: Model<PhotoDoc>) {}

  static async create(conn: Connection) {
    const model = createPhotoModel(conn);
    await model.init();
    return new MongoPhotoRepository(model);
  }

  async list(userId: string, { kind, targetId }: PhotoTarget): Promise<Photo[]> {
    const docs = await this.model
      .find({ userId, kind, targetId })
      .sort({ _id: 1 })
      .lean<PhotoDoc[]>();
    return docs.map(toDomain);
  }

  async listFor(userId: string, targets: readonly PhotoTarget[]): Promise<Photo[]> {
    if (targets.length === 0) return [];
    const docs = await this.model
      .find({ userId, $or: targets.map(({ kind, targetId }) => ({ kind, targetId })) })
      .sort({ _id: 1 })
      .lean<PhotoDoc[]>();
    return docs.map(toDomain);
  }

  async listOnDay(userId: string, date: string, targets: readonly PhotoTarget[]): Promise<Photo[]> {
    const docs = await this.model
      .find({
        userId,
        $or: [{ date }, ...targets.map(({ kind, targetId }) => ({ kind, targetId }))],
      })
      .sort({ _id: 1 })
      .lean<PhotoDoc[]>();
    return docs.map(toDomain);
  }

  async findById(userId: string, id: string): Promise<Photo | null> {
    const doc = await this.model.findOne({ _id: id, userId }).lean<PhotoDoc>();
    return doc ? toDomain(doc) : null;
  }

  async insert({ id, ...photo }: Omit<Photo, 'createdAt'>): Promise<Photo> {
    const created = await this.model.create({ _id: id, ...photo });
    return toDomain(created.toObject());
  }

  async delete(userId: string, ids: readonly string[]) {
    await this.model.deleteMany({ userId, _id: { $in: [...ids] } });
  }

  async targets(userId: string): Promise<PhotoTarget[]> {
    const docs = await this.model.find({ userId }, { kind: 1, targetId: 1 }).lean<PhotoDoc[]>();
    const once = new Map(docs.map((d) => [`${d.kind}:${d.targetId}`, d]));
    return [...once.values()].map(({ kind, targetId }) => ({ kind, targetId }));
  }
}
