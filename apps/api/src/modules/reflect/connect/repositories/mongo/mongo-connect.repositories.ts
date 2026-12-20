import { sessionOf } from '../../../../../shared/db/mongo-unit-of-work.js';
import type { Tx } from '../../../../../shared/db/unit-of-work.js';
import { readInitiators } from '../../../../../shared/initiators.js';
import type {
  CustomMedium,
  Interaction,
  NewInteraction,
  NewPerson,
  Person,
} from '../../domain/types.js';
import type {
  ConnectModels,
  InteractionDoc,
  MediumDoc,
  PersonDoc,
  TemplateDoc,
} from '../../models/connect.models.js';
import type {
  InteractionPatch,
  InteractionRepository,
  MediumRepository,
  PersonPatch,
  PersonRepository,
  TemplateRepository,
} from '../connect.repository.js';

function toPerson(doc: PersonDoc): Person {
  return {
    id: doc._id,
    userId: doc.userId,
    name: doc.name,
    group: doc.group,
    from: doc.from,
    metAt: doc.metAt,
    dob: doc.dob,
    document: doc.document,
    askNext: [...((doc.askNext as string[] | undefined) ?? [])],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toInteraction(doc: InteractionDoc): Interaction {
  return {
    id: doc._id,
    userId: doc.userId,
    personIds: [...doc.personIds],
    date: doc.date,
    start: doc.start,
    end: doc.end,
    summary: doc.summary,
    medium: doc.medium,
    initiatedBy: readInitiators(doc.initiatedBy, doc.personIds),
    topic: doc.topic,
    reason: doc.reason,
    timeEntryId: doc.timeEntryId,
    source: doc.source,
    externalId: doc.externalId,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class MongoPersonRepository implements PersonRepository {
  constructor(private readonly model: ConnectModels['people']) {}

  async list(userId: string): Promise<Person[]> {
    const docs = await this.model
      .find({ userId })
      .collation({ locale: 'en' })
      .sort({ name: 1 })
      .lean<PersonDoc[]>();
    return docs.map(toPerson);
  }

  async findById(userId: string, id: string, tx?: Tx): Promise<Person | null> {
    const doc = await this.model
      .findOne({ _id: id, userId })
      .session(sessionOf(tx) ?? null)
      .lean<PersonDoc>();
    return doc ? toPerson(doc) : null;
  }

  countByIds(userId: string, ids: readonly string[], tx?: Tx): Promise<number> {
    return this.model
      .countDocuments({ userId, _id: { $in: [...ids] } })
      .session(sessionOf(tx) ?? null)
      .exec();
  }

  async create(person: NewPerson): Promise<Person> {
    const { id, ...fields } = person;
    const doc = await this.model.create({ _id: id, ...fields });
    return toPerson(doc.toObject());
  }

  async update(userId: string, id: string, patch: PersonPatch): Promise<Person | null> {
    const doc = await this.model
      .findOneAndUpdate({ _id: id, userId }, { $set: patch }, { returnDocument: 'after' })
      .lean<PersonDoc>();
    return doc ? toPerson(doc) : null;
  }

  async delete(userId: string, id: string, tx: Tx): Promise<boolean> {
    const res = await this.model.deleteOne({ _id: id, userId }, { session: sessionOf(tx) });
    return res.deletedCount === 1;
  }
}

export class MongoInteractionRepository implements InteractionRepository {
  constructor(private readonly model: ConnectModels['interactions']) {}

  async findById(userId: string, id: string, tx?: Tx): Promise<Interaction | null> {
    const doc = await this.model
      .findOne({ _id: id, userId })
      .session(sessionOf(tx) ?? null)
      .lean<InteractionDoc>();
    return doc ? toInteraction(doc) : null;
  }

  async idsAmong(userId: string, ids: readonly string[]): Promise<string[]> {
    const docs = await this.model
      .find({ userId, _id: { $in: [...ids] } })
      .select('_id')
      .lean<{ _id: string }[]>();
    return docs.map((doc) => doc._id);
  }

  async list(
    userId: string,
    {
      personId,
      range,
    }: {
      personId?: string;
      range?: { from: Date; to: Date; fromDate: string; toDate: string };
    },
  ): Promise<Interaction[]> {
    const docs = await this.model
      .find({
        userId,
        ...(personId && { personIds: personId }),
        ...(range && {
          $or: [
            { start: { $lt: range.to }, end: { $gt: range.from } },
            { date: { $gte: range.fromDate, $lte: range.toDate } },
          ],
        }),
      })
      .lean<InteractionDoc[]>();
    return docs.map(toInteraction);
  }

  async create(interaction: NewInteraction, tx: Tx): Promise<Interaction> {
    const { id, ...fields } = interaction;
    const [doc] = await this.model.create([{ _id: id, ...fields }], { session: sessionOf(tx) });
    if (!doc) throw new Error('Interaction was not created');
    return toInteraction(doc.toObject());
  }

  async update(userId: string, id: string, patch: InteractionPatch, tx: Tx) {
    const doc = await this.model
      .findOneAndUpdate({ _id: id, userId }, { $set: patch }, { returnDocument: 'after' })
      .session(sessionOf(tx) ?? null)
      .lean<InteractionDoc>();
    return doc ? toInteraction(doc) : null;
  }

  async delete(userId: string, id: string): Promise<boolean> {
    return (await this.model.deleteOne({ _id: id, userId })).deletedCount === 1;
  }

  async detachPerson(userId: string, personId: string, tx: Tx): Promise<void> {
    const session = sessionOf(tx);
    await this.model.deleteMany({ userId, personIds: [personId] }, { session });
    await this.model.updateMany(
      { userId, personIds: personId },
      { $pull: { personIds: personId } },
      { session },
    );
    // Matched on its own: `$pull` fails on the single word older records hold here.
    await this.model.updateMany(
      { userId, initiatedBy: personId },
      { $pull: { initiatedBy: personId } },
      { session },
    );
  }
}

export class MongoTemplateRepository implements TemplateRepository {
  constructor(private readonly model: ConnectModels['templates']) {}

  async get(userId: string): Promise<string | null> {
    const doc = await this.model.findById(userId).lean<TemplateDoc>();
    return doc ? doc.template : null;
  }

  async set(userId: string, template: string): Promise<void> {
    await this.model.updateOne({ _id: userId }, { $set: { template } }, { upsert: true });
  }
}

const toMedium = (doc: MediumDoc): CustomMedium => ({
  id: doc._id,
  userId: doc.userId,
  name: doc.name,
});

export class MongoMediumRepository implements MediumRepository {
  constructor(private readonly model: ConnectModels['mediums']) {}

  async list(userId: string): Promise<CustomMedium[]> {
    // Ids are UUIDv7, so they sort by when they were made.
    const docs = await this.model.find({ userId }).sort({ _id: 1 }).lean<MediumDoc[]>();
    return docs.map(toMedium);
  }

  async exists(userId: string, id: string, tx?: Tx): Promise<boolean> {
    const count = await this.model
      .countDocuments({ _id: id, userId })
      .session(sessionOf(tx) ?? null)
      .exec();
    return count > 0;
  }

  async create({ id, userId, name }: CustomMedium): Promise<CustomMedium> {
    const doc = await this.model.create({ _id: id, userId, name });
    return toMedium(doc.toObject());
  }

  async rename(userId: string, id: string, name: string): Promise<CustomMedium | null> {
    const doc = await this.model
      .findOneAndUpdate({ _id: id, userId }, { $set: { name } }, { returnDocument: 'after' })
      .lean<MediumDoc>();
    return doc ? toMedium(doc) : null;
  }
}
