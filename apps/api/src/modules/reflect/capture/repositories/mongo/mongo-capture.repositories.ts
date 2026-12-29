import type { Model } from 'mongoose';
import { sessionOf } from '../../../../../shared/db/mongo-unit-of-work.js';
import { isDuplicateKeyError, toDomain } from '../../../../../shared/db/schema-helpers.js';
import type { Tx } from '../../../../../shared/db/unit-of-work.js';
import { ConflictError } from '../../../../../shared/errors/app-error.js';
import type {
  Feeling,
  FeelingType,
  NewFeeling,
  NewFeelingType,
  Moment,
  NewThought,
  Thought,
} from '../../domain/types.js';
import type {
  CaptureModels,
  FeelingDoc,
  FeelingTypeDoc,
  ThoughtDoc,
} from '../../models/capture.models.js';
import type {
  EntryLikeRepository,
  FeelingRepository,
  FeelingTypeRepository,
  ThoughtRepository,
} from '../capture.repository.js';

function toFeelingType(doc: FeelingTypeDoc): FeelingType {
  return {
    id: doc._id,
    userId: doc.userId,
    name: doc.name,
    color: doc.color,
    tone: doc.tone,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

const exists = () =>
  new ConflictError('FEELING_EXISTS', 'You already have a feeling with that name');

export class MongoFeelingTypeRepository implements FeelingTypeRepository {
  constructor(private readonly model: CaptureModels['feelingTypes']) {}

  async list(userId: string): Promise<FeelingType[]> {
    const docs = await this.model
      .find({ userId })
      .sort({ tone: -1, nameKey: 1 })
      .lean<FeelingTypeDoc[]>();
    return docs.map(toFeelingType);
  }

  async findById(userId: string, id: string): Promise<FeelingType | null> {
    const doc = await this.model.findOne({ _id: id, userId }).lean<FeelingTypeDoc>();
    return doc ? toFeelingType(doc) : null;
  }

  async create(type: NewFeelingType): Promise<FeelingType> {
    const { id, ...fields } = type;
    try {
      const doc = await this.model.create({
        _id: id,
        ...fields,
        nameKey: fields.name.toLowerCase(),
      });
      return toFeelingType(doc.toObject());
    } catch (err) {
      if (isDuplicateKeyError(err)) throw exists();
      throw err;
    }
  }

  async update(
    userId: string,
    id: string,
    patch: Partial<Pick<FeelingType, 'name' | 'color' | 'tone'>>,
  ): Promise<FeelingType | null> {
    try {
      const doc = await this.model
        .findOneAndUpdate(
          { _id: id, userId },
          { $set: { ...patch, ...(patch.name && { nameKey: patch.name.toLowerCase() }) } },
          { returnDocument: 'after' },
        )
        .lean<FeelingTypeDoc>();
      return doc ? toFeelingType(doc) : null;
    } catch (err) {
      if (isDuplicateKeyError(err)) throw exists();
      throw err;
    }
  }

  async delete(userId: string, id: string): Promise<boolean> {
    return (await this.model.deleteOne({ _id: id, userId })).deletedCount === 1;
  }
}

type Doc = {
  _id: string;
  userId: string;
  at: Date;
  personIds: string[];
  // Missing on records written before these fields existed.
  eventIds?: string[];
  interactionIds?: string[];
  moment?: Moment;
};

class MongoEntryLikeRepository<
  TDoc extends Doc,
  T,
  TNew extends { id: string },
> implements EntryLikeRepository<T, TNew> {
  /** The model without its schema type: Mongoose's generics don't resolve for a type parameter. */
  protected readonly model: Model<Doc>;

  constructor(
    model: Model<TDoc>,
    private readonly map: (doc: TDoc) => T,
  ) {
    this.model = model as unknown as Model<Doc>;
  }

  async list(
    userId: string,
    {
      personId,
      eventId,
      linked,
      actionable,
      from,
      to,
    }: {
      personId?: string;
      eventId?: string;
      linked?: boolean;
      actionable?: boolean;
      from?: Date;
      to?: Date;
    },
  ): Promise<T[]> {
    const docs = await this.model
      .find({
        userId,
        ...(personId && { personIds: personId }),
        ...(eventId && { eventIds: eventId }),
        ...(linked && {
          $or: [{ 'eventIds.0': { $exists: true } }, { 'interactionIds.0': { $exists: true } }],
        }),
        ...(actionable && { actionable: true }),
        ...(from && to && { at: { $gte: from, $lt: to } }),
      })
      .sort({ at: -1, _id: -1 })
      .lean<TDoc[]>();
    return docs.map((doc) => this.map(doc));
  }

  async findById(userId: string, id: string): Promise<T | null> {
    const doc = await this.model.findOne({ _id: id, userId }).lean<TDoc>();
    return doc ? this.map(doc) : null;
  }

  async create(record: TNew): Promise<T> {
    const { id, ...fields } = record;
    const doc = await this.model.create({ _id: id, ...fields });
    return this.map(doc.toObject() as unknown as TDoc);
  }

  async update(userId: string, id: string, patch: Partial<TNew>): Promise<T | null> {
    const doc = await this.model
      .findOneAndUpdate({ _id: id, userId }, { $set: patch }, { returnDocument: 'after' })
      .lean<TDoc>();
    return doc ? this.map(doc) : null;
  }

  async delete(userId: string, id: string): Promise<boolean> {
    return (await this.model.deleteOne({ _id: id, userId })).deletedCount === 1;
  }

  async detachEvent(userId: string, eventId: string, tx: Tx): Promise<void> {
    await this.model.updateMany(
      { userId, eventIds: eventId },
      { $pull: { eventIds: eventId } },
      { session: sessionOf(tx) },
    );
  }

  async detachPerson(userId: string, personId: string, tx: Tx): Promise<void> {
    await this.model.updateMany(
      { userId, personIds: personId },
      { $pull: { personIds: personId } },
      { session: sessionOf(tx) },
    );
  }
}

const plain = <TDoc extends Doc>(doc: TDoc) => {
  const out = toDomain(doc);
  return {
    ...out,
    personIds: [...out.personIds],
    eventIds: [...(out.eventIds ?? [])],
    interactionIds: [...(out.interactionIds ?? [])],
    moment: out.moment ?? 'day',
  };
};

export class MongoFeelingRepository
  extends MongoEntryLikeRepository<FeelingDoc, Feeling, NewFeeling>
  implements FeelingRepository
{
  constructor(model: CaptureModels['feelings']) {
    // Feelings from before outcomes existed have nothing in that field.
    super(model, (doc) => ({
      ...plain(doc),
      outcome: doc.outcome ?? null,
      untimed: doc.untimed ?? false,
    }));
  }

  async existsOfType(userId: string, feelingTypeId: string): Promise<boolean> {
    return (await this.model.exists({ userId, feelingTypeId })) !== null;
  }
}

export class MongoThoughtRepository
  extends MongoEntryLikeRepository<ThoughtDoc, Thought, NewThought>
  implements ThoughtRepository
{
  constructor(model: CaptureModels['thoughts']) {
    super(model, (doc) => ({
      ...plain(doc),
      actionable: doc.actionable ?? false,
      doneAt: doc.doneAt ?? null,
      taskId: doc.taskId ?? null,
    }));
  }
}
