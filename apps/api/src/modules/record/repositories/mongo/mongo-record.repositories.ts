import { sessionOf } from '../../../../shared/db/mongo-unit-of-work.js';
import { toDomain } from '../../../../shared/db/schema-helpers.js';
import type { Tx } from '../../../../shared/db/unit-of-work.js';
import type { Asset, Card, Job, Note, NoteHead, NoteVersion } from '../../domain/types.js';
import type { RecordModels } from '../../models/record.models.js';
import type {
  CardRepository,
  JobRepository,
  NewCard,
  NewJob,
  NewNote,
  NewVersion,
  NoteRepository,
} from '../record.repository.js';

const session = (tx?: Tx) => sessionOf(tx) ?? null;
const inTx = (tx?: Tx) => ({ session: sessionOf(tx) });
// Lean documents are untyped here, so each caller names what it asked for.
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const one = <T>(doc: unknown) => (doc ? (toDomain(doc as { _id: string }) as T) : null);
const many = <T>(docs: unknown[]) => docs.map((d) => toDomain(d as { _id: string }) as T);
/** Notes saved before folders existed have no `isFolder`. */
const withFolder = <T extends object>(note: T) => ({
  ...note,
  isFolder: (note as { isFolder?: boolean }).isFolder === true,
  goalIds: (note as { goalIds?: string[] }).goalIds ?? [],
  revise: (note as { revise?: boolean | null }).revise ?? null,
});
function doc<T extends { id: string }>({ id, ...rest }: T) {
  return { _id: id, ...rest };
}

export class MongoNoteRepository implements NoteRepository {
  constructor(private readonly models: RecordModels) {}

  async listHeads(userId: string, tx?: Tx) {
    const docs = await this.models.notes
      .find({ userId }, { blocks: 0 })
      .sort({ order: 1, _id: 1 })
      .session(session(tx))
      .lean();
    return many<NoteHead>(docs).map(withFolder);
  }

  async findById(userId: string, id: string, tx?: Tx) {
    const found = one<Note>(
      await this.models.notes.findOne({ _id: id, userId }).session(session(tx)).lean(),
    );
    return found && withFolder(found);
  }

  async insert(note: NewNote, tx?: Tx) {
    const created = await new this.models.notes(doc(note)).save(inTx(tx));
    return toDomain(created.toObject()) as unknown as Note;
  }

  async updateContent(
    userId: string,
    id: string,
    revision: number,
    content: { title?: string | undefined; blocks?: Note['blocks'] | undefined },
    tx?: Tx,
  ) {
    const { title, blocks } = content;
    const set = { ...(title !== undefined && { title }), ...(blocks && { blocks }) };
    const updated = await this.models.notes
      .findOneAndUpdate(
        { _id: id, userId, revision },
        { $set: set, $inc: { revision: 1 } },
        { returnDocument: 'after', session: sessionOf(tx) },
      )
      .lean();
    return one<Note>(updated);
  }

  async setParent(userId: string, ids: readonly string[], parentNoteId: string | null, tx?: Tx) {
    await this.models.notes.updateMany(
      { userId, _id: { $in: [...ids] } },
      { $set: { parentNoteId } },
      inTx(tx),
    );
  }

  async setGoals(userId: string, id: string, goalIds: readonly string[], tx?: Tx) {
    await this.models.notes.updateOne(
      { userId, _id: id },
      { $set: { goalIds: [...goalIds] } },
      inTx(tx),
    );
  }

  async setRevise(userId: string, ids: readonly string[], revise: boolean | null, tx?: Tx) {
    await this.models.notes.updateMany(
      { userId, _id: { $in: [...ids] } },
      { $set: { revise } },
      inTx(tx),
    );
  }

  async delete(userId: string, ids: readonly string[], tx?: Tx) {
    await this.models.notes.deleteMany({ userId, _id: { $in: [...ids] } }, inTx(tx));
  }

  async listVersions(userId: string, noteId: string, tx?: Tx) {
    const docs = await this.models.versions
      .find({ userId, noteId })
      .sort({ _id: -1 })
      .session(session(tx))
      .lean();
    return many<NoteVersion>(docs);
  }

  async addVersion(version: NewVersion, keep: number, tx?: Tx) {
    await this.models.versions.create([doc(version)], inTx(tx));
    const old = await this.models.versions
      .find({ userId: version.userId, noteId: version.noteId }, { _id: 1 })
      .sort({ _id: -1 })
      .skip(keep)
      .session(session(tx))
      .lean();
    if (old.length > 0) {
      await this.models.versions.deleteMany({ _id: { $in: old.map((v) => v._id) } }, inTx(tx));
    }
  }

  async findAsset(userId: string, id: string) {
    return one<Asset>(await this.models.assets.findOne({ _id: id, userId }).lean());
  }

  async insertAsset(asset: Asset) {
    await this.models.assets.create(doc(asset));
  }

  async deleteNoteExtras(userId: string, noteIds: readonly string[], tx?: Tx) {
    const filter = { userId, noteId: { $in: [...noteIds] } };
    const assets = await this.models.assets.find(filter, { _id: 1 }).session(session(tx)).lean();
    await this.models.assets.deleteMany(filter, inTx(tx));
    await this.models.versions.deleteMany(filter, inTx(tx));
    await this.models.cards.deleteMany(filter, inTx(tx));
    return assets.map((a) => a._id);
  }
}

export class MongoJobRepository implements JobRepository {
  constructor(private readonly models: RecordModels) {}

  async findById(userId: string, id: string) {
    return one<Job>(await this.models.jobs.findOne({ _id: id, userId }).lean());
  }

  async listOpen(userId: string) {
    const docs = await this.models.jobs
      .find({ userId, status: { $ne: 'applied' } })
      .sort({ _id: -1 })
      .limit(20)
      .lean();
    return many<Job>(docs);
  }

  async insert(job: NewJob) {
    const created = await this.models.jobs.create(doc(job));
    return toDomain(created.toObject()) as unknown as Job;
  }

  async update(userId: string, id: string, patch: Partial<NewJob>, tx?: Tx) {
    await this.models.jobs.updateOne({ _id: id, userId }, { $set: patch }, inTx(tx));
  }

  async delete(userId: string, id: string) {
    await this.models.jobs.deleteOne({ _id: id, userId });
  }
}

export class MongoCardRepository implements CardRepository {
  constructor(private readonly models: RecordModels) {}

  async list(userId: string) {
    return many<Card>(await this.models.cards.find({ userId }).sort({ due: 1, _id: 1 }).lean());
  }

  async findById(userId: string, id: string) {
    return one<Card>(await this.models.cards.findOne({ _id: id, userId }).lean());
  }

  async insert(cards: readonly NewCard[], tx?: Tx) {
    if (cards.length === 0) return;
    await this.models.cards.insertMany(cards.map(doc), inTx(tx));
  }

  async update(userId: string, id: string, patch: Partial<NewCard>) {
    await this.models.cards.updateOne({ _id: id, userId }, { $set: patch });
  }

  async delete(userId: string, id: string) {
    await this.models.cards.deleteOne({ _id: id, userId });
  }
}
