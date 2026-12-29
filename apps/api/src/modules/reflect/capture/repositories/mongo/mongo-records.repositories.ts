import { sessionOf } from '../../../../../shared/db/mongo-unit-of-work.js';
import { isDuplicateKeyError } from '../../../../../shared/db/schema-helpers.js';
import type { Tx } from '../../../../../shared/db/unit-of-work.js';
import type { DateString } from '../../../../../shared/time/dates.js';
import type {
  CaptureEvent,
  Journal,
  NewCaptureEvent,
  NewProgress,
  Plan,
  Progress,
} from '../../domain/types.js';
import type {
  CaptureModels,
  EventDoc,
  JournalDoc,
  PlanDoc,
  ProgressDoc,
} from '../../models/capture.models.js';
import type {
  DateRange,
  DayPage,
  EventRepository,
  JournalRepository,
  PlanRepository,
  ProgressRepository,
} from '../records.repository.js';

const days = (range: DateRange | undefined, before?: string) =>
  range || before
    ? {
        date: {
          ...(range && { $gte: range.from, $lte: range.to }),
          ...(before && { $lt: before }),
        },
      }
    : {};

const toEvent = (d: EventDoc): CaptureEvent => ({
  id: d._id,
  userId: d.userId,
  description: d.description,
  at: d.at,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toJournal = (d: JournalDoc): Journal => ({
  id: d._id,
  userId: d.userId,
  categoryId: d.categoryId,
  date: d.date,
  text: d.text,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toPlan = (d: PlanDoc): Plan => ({
  id: d._id,
  userId: d.userId,
  date: d.date,
  text: d.text,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toProgress = (d: ProgressDoc): Progress => ({
  id: d._id,
  userId: d.userId,
  date: d.date,
  text: d.text,
  goalIds: [...d.goalIds],
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

/** Two first writes of the same page can race on the unique index; the loser just retries. */
async function upsert<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (err) {
    if (!isDuplicateKeyError(err)) throw err;
    return write();
  }
}

export class MongoEventRepository implements EventRepository {
  constructor(private readonly model: CaptureModels['events']) {}

  async list(
    userId: string,
    range?: { from: Date; to: Date },
    { limit, before }: { limit?: number; before?: { at: Date; id: string | undefined } } = {},
  ): Promise<CaptureEvent[]> {
    const older = before && {
      $or: [
        { at: { $lt: before.at } },
        ...(before.id ? [{ at: before.at, _id: { $lt: before.id } }] : []),
      ],
    };
    const docs = await this.model
      .find({ userId, ...(range && { at: { $gte: range.from, $lt: range.to } }), ...older })
      .sort({ at: -1, _id: -1 })
      .limit(limit ?? 0)
      .lean<EventDoc[]>();
    return docs.map(toEvent);
  }

  async findById(userId: string, id: string): Promise<CaptureEvent | null> {
    const doc = await this.model.findOne({ _id: id, userId }).lean<EventDoc>();
    return doc ? toEvent(doc) : null;
  }

  countByIds(userId: string, ids: readonly string[]): Promise<number> {
    return this.model.countDocuments({ userId, _id: { $in: [...ids] } });
  }

  async create(event: NewCaptureEvent): Promise<CaptureEvent> {
    const { id, ...fields } = event;
    const doc = await this.model.create({ _id: id, ...fields });
    return toEvent(doc.toObject());
  }

  async update(
    userId: string,
    id: string,
    patch: Partial<Pick<CaptureEvent, 'description' | 'at'>>,
  ): Promise<CaptureEvent | null> {
    const doc = await this.model
      .findOneAndUpdate({ _id: id, userId }, { $set: patch }, { returnDocument: 'after' })
      .lean<EventDoc>();
    return doc ? toEvent(doc) : null;
  }

  async delete(userId: string, id: string, tx: Tx): Promise<boolean> {
    const res = await this.model.deleteOne({ _id: id, userId }, { session: sessionOf(tx) });
    return res.deletedCount === 1;
  }
}

export class MongoJournalRepository implements JournalRepository {
  constructor(private readonly model: CaptureModels['journals']) {}

  async list(
    userId: string,
    { categoryId, range, limit, before }: { categoryId?: string; range?: DateRange } & DayPage,
  ): Promise<Journal[]> {
    const docs = await this.model
      .find({ userId, ...(categoryId && { categoryId }), ...days(range, before) })
      .sort({ date: -1, _id: -1 })
      .limit(limit ?? 0)
      .lean<JournalDoc[]>();
    return docs.map(toJournal);
  }

  async put(
    page: Pick<Journal, 'id' | 'userId' | 'categoryId' | 'date' | 'text'>,
  ): Promise<Journal> {
    const { id, userId, categoryId, date, text } = page;
    const doc = await upsert(() =>
      this.model
        .findOneAndUpdate(
          { userId, categoryId, date },
          { $set: { text }, $setOnInsert: { _id: id } },
          { upsert: true, returnDocument: 'after' },
        )
        .lean<JournalDoc>(),
    );
    return toJournal(doc);
  }

  async append(
    page: Pick<Journal, 'id' | 'userId' | 'categoryId' | 'date'>,
    paragraph: string,
    tx: Tx,
  ): Promise<void> {
    const { id, userId, categoryId, date } = page;
    const session = sessionOf(tx) ?? null;
    const current = await this.model
      .findOne({ userId, categoryId, date })
      .session(session)
      .lean<JournalDoc>();
    const text = current?.text.trim() ? `${current.text.trimEnd()}\n\n${paragraph}` : paragraph;
    await this.model
      .findOneAndUpdate(
        { userId, categoryId, date },
        { $set: { text }, $setOnInsert: { _id: id } },
        { upsert: true },
      )
      .session(session);
  }

  async delete(userId: string, categoryId: string, date: DateString): Promise<boolean> {
    return (await this.model.deleteOne({ userId, categoryId, date })).deletedCount === 1;
  }

  async existsInCategory(userId: string, categoryId: string, tx: Tx): Promise<boolean> {
    const found = await this.model.exists({ userId, categoryId }).session(sessionOf(tx) ?? null);
    return found !== null;
  }
}

export class MongoPlanRepository implements PlanRepository {
  constructor(private readonly model: CaptureModels['plans']) {}

  async list(userId: string, range?: DateRange, { limit, before }: DayPage = {}): Promise<Plan[]> {
    const docs = await this.model
      .find({ userId, ...days(range, before) })
      .sort({ date: -1 })
      .limit(limit ?? 0)
      .lean<PlanDoc[]>();
    return docs.map(toPlan);
  }

  async put(plan: Pick<Plan, 'id' | 'userId' | 'date' | 'text'>): Promise<Plan> {
    const { id, userId, date, text } = plan;
    const doc = await upsert(() =>
      this.model
        .findOneAndUpdate(
          { userId, date },
          { $set: { text }, $setOnInsert: { _id: id } },
          { upsert: true, returnDocument: 'after' },
        )
        .lean<PlanDoc>(),
    );
    return toPlan(doc);
  }

  async delete(userId: string, date: DateString): Promise<boolean> {
    return (await this.model.deleteOne({ userId, date })).deletedCount === 1;
  }
}

export class MongoProgressRepository implements ProgressRepository {
  constructor(private readonly model: CaptureModels['progress']) {}

  async list(
    userId: string,
    { goalId, range }: { goalId?: string; range?: DateRange },
  ): Promise<Progress[]> {
    const docs = await this.model
      .find({ userId, ...(goalId && { goalIds: goalId }), ...days(range) })
      .sort({ date: -1, _id: -1 })
      .lean<ProgressDoc[]>();
    return docs.map(toProgress);
  }

  async create(note: NewProgress): Promise<Progress> {
    const { id, ...fields } = note;
    const doc = await this.model.create({ _id: id, ...fields });
    return toProgress(doc.toObject());
  }

  async update(
    userId: string,
    id: string,
    patch: Partial<Pick<Progress, 'date' | 'text' | 'goalIds'>>,
  ): Promise<Progress | null> {
    const doc = await this.model
      .findOneAndUpdate({ _id: id, userId }, { $set: patch }, { returnDocument: 'after' })
      .lean<ProgressDoc>();
    return doc ? toProgress(doc) : null;
  }

  async delete(userId: string, id: string): Promise<boolean> {
    return (await this.model.deleteOne({ _id: id, userId })).deletedCount === 1;
  }

  async detachGoals(userId: string, goalIds: readonly string[], tx: Tx): Promise<void> {
    await this.model.updateMany(
      { userId, goalIds: { $in: [...goalIds] } },
      { $pull: { goalIds: { $in: [...goalIds] } } },
      { session: sessionOf(tx) },
    );
  }
}
