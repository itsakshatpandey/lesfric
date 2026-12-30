import { isDuplicateKeyError } from '../../../../shared/db/schema-helpers.js';
import type { NewCompany } from '../../domain/catalogue.js';
import type {
  Company,
  Job,
  MailNote,
  MailStatus,
  Profile,
  ReachStateDoc,
  Resume,
  Settings,
} from '../../domain/types.js';
import { DEFAULT_SETTINGS } from '../../domain/types.js';
import type { ReachModels } from '../../models/reach.models.js';
import type { JobHead, JobPatch, NewJob, ReachRepository, SeenPage } from '../reach.repository.js';

/** Drops what is only there for the database. */
// The type says what the caller read, which the database can't.
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
function toPlain<T>(doc: unknown): T {
  const { _id, userId, createdAt, updatedAt, ...rest } = doc as Record<string, unknown>;
  return { id: _id, ...rest } as T;
}
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const one = <T>(doc: unknown) => (doc ? toPlain<T>(doc) : null);
const many = <T>(docs: unknown[]) => docs.map((d) => toPlain<T>(d));
const noText = { description: 0, questions: 0 } as const;

export class MongoReachRepository implements ReachRepository {
  constructor(private readonly models: ReachModels) {}

  async getSettings(userId: string) {
    const doc = await this.models.settings.findOne({ userId }).lean();
    if (!doc) return null;
    const { id, ...settings } = toPlain<Settings & { id: string }>(doc);
    // Settings saved before a setting existed get its default.
    return { ...DEFAULT_SETTINGS, ...settings };
  }

  async saveSettings(userId: string, id: string, settings: Settings) {
    await this.models.settings.updateOne(
      { userId },
      { $set: settings, $setOnInsert: { _id: id } },
      { upsert: true },
    );
  }

  async userIds() {
    const docs = await this.models.settings.find({}, { userId: 1 }).lean();
    return docs.map((d) => d.userId);
  }

  async state(userId: string, id: string) {
    let doc = await this.models.states.findOne({ userId }).lean();
    if (!doc) {
      try {
        await new this.models.states({ _id: id, userId }).save();
      } catch (err) {
        if (!isDuplicateKeyError(err)) throw err;
      }
      doc = await this.models.states.findOne({ userId }).lean();
    }
    return toPlain<ReachStateDoc>(doc);
  }

  async patchState(userId: string, patch: Partial<ReachStateDoc>) {
    await this.models.states.updateOne({ userId }, { $set: patch });
  }

  async setBoard(userId: string, name: string, board: { at: Date; error: string | null }) {
    await this.models.states.updateOne({ userId }, { $set: { [`boards.${name}`]: board } });
  }

  async lockCheck(userId: string, now: Date, until: Date) {
    const result = await this.models.states.updateOne(
      { userId, $or: [{ checkingUntil: null }, { checkingUntil: { $lt: now } }] },
      { $set: { checkingUntil: until } },
    );
    return result.modifiedCount === 1;
  }

  async listCompanies(userId: string) {
    return many<Company>(await this.models.companies.find({ userId }).sort({ name: 1 }).lean());
  }

  async findCompany(userId: string, id: string) {
    return one<Company>(await this.models.companies.findOne({ _id: id, userId }).lean());
  }

  async insertCompanies(userId: string, companies: (NewCompany & { id: string })[]) {
    if (!companies.length) return 0;
    const docs = companies.map(({ id, ...rest }) => ({ _id: id, userId, ...rest }));
    try {
      return (await this.models.companies.insertMany(docs, { ordered: false })).length;
    } catch (err) {
      // With `ordered: false` the rest still went in; only names already there failed.
      if (!isDuplicateKeyError(err)) throw err;
      return (err as { insertedDocs?: unknown[] }).insertedDocs?.length ?? 0;
    }
  }

  async updateCompany(userId: string, id: string, patch: Partial<NewCompany>) {
    return one<Company>(
      await this.models.companies
        .findOneAndUpdate({ _id: id, userId }, { $set: patch }, { returnDocument: 'after' })
        .lean(),
    );
  }

  async deleteCompany(userId: string, id: string) {
    return (await this.models.companies.deleteOne({ _id: id, userId })).deletedCount === 1;
  }

  async listJobHeads(userId: string) {
    return many<JobHead>(await this.models.jobs.find({ userId }, noText).lean());
  }

  async findJob(userId: string, id: string) {
    return one<Job>(await this.models.jobs.findOne({ _id: id, userId }).lean());
  }

  async jobsOfCompany(userId: string, companyId: string) {
    return many<JobHead>(await this.models.jobs.find({ userId, companyId }, noText).lean());
  }

  async jobsOfOrigin(userId: string, origin: Job['origin']) {
    return many<JobHead>(await this.models.jobs.find({ userId, origin }, noText).lean());
  }

  async jobsByKeys(userId: string, keys: string[]) {
    return many<JobHead>(
      await this.models.jobs.find({ userId, key: { $in: keys } }, noText).lean(),
    );
  }

  async jobsAfter(userId: string, afterId: string, limit: number) {
    return many<Job>(
      await this.models.jobs
        .find({ userId, _id: { $gt: afterId } })
        .sort({ _id: 1 })
        .limit(limit)
        .lean(),
    );
  }

  async fitQueue(userId: string) {
    return many<JobHead>(
      await this.models.jobs
        .find(
          {
            userId,
            closedAt: null,
            fit: null,
            verdict: { $in: ['match', 'maybe'] },
            stage: { $in: ['new', 'shortlisted'] },
            description: { $nin: [null, ''] },
          },
          noText,
        )
        .lean(),
    );
  }

  async insertJob(userId: string, { id, ...job }: NewJob) {
    try {
      await new this.models.jobs({ _id: id, userId, ...job }).save();
      return true;
    } catch (err) {
      if (isDuplicateKeyError(err)) return false;
      throw err;
    }
  }

  async updateJob(userId: string, id: string, patch: JobPatch) {
    await this.models.jobs.updateOne({ _id: id, userId }, { $set: patch });
  }

  async getProfile(userId: string) {
    const doc = await this.models.profiles.findOne({ userId }).lean();
    if (!doc) return null;
    const { id, ...profile } = toPlain<Profile & { id: string }>(doc);
    return profile;
  }

  async saveProfile(userId: string, id: string, profile: Partial<Profile>) {
    const blank = {
      contact: { firstName: '', lastName: '', email: '', phone: '', city: '', links: [] },
    };
    await this.models.profiles.updateOne(
      { userId },
      {
        $set: profile,
        $setOnInsert: { _id: id, ...(profile.contact ? {} : blank) },
      },
      { upsert: true },
    );
  }

  async resumeForJob(userId: string, jobId: string) {
    // A locked resume is what was sent, so it comes first.
    return one<Resume>(
      await this.models.resumes.findOne({ userId, jobId }).sort({ lockedAt: -1, _id: -1 }).lean(),
    );
  }

  async findResume(userId: string, id: string) {
    return one<Resume>(await this.models.resumes.findOne({ _id: id, userId }).lean());
  }

  async saveResume(userId: string, { id, ...resume }: Resume) {
    await this.models.resumes.updateOne({ _id: id, userId }, { $set: resume }, { upsert: true });
  }

  async resumeJobIds(userId: string) {
    return this.models.resumes.distinct('jobId', { userId });
  }

  async seenPages(userId: string, source: string) {
    const docs = await this.models.seen.find({ userId, source }).lean();
    return docs.map((d): SeenPage => ({ url: d.url, lastmod: d.lastmod }));
  }

  async markSeen(userId: string, source: string, pages: (SeenPage & { id: string })[]) {
    if (!pages.length) return;
    await this.models.seen.bulkWrite(
      pages.map(({ id, url, lastmod }) => ({
        updateOne: {
          filter: { userId, source, url },
          update: { $set: { lastmod }, $setOnInsert: { _id: id } },
          upsert: true,
        },
      })),
    );
  }

  async knownMailIds(userId: string, messageIds: string[]) {
    const docs = await this.models.mail
      .find({ userId, messageId: { $in: messageIds } }, { messageId: 1 })
      .lean();
    return docs.map((d) => d.messageId);
  }

  async insertMail(userId: string, { id, ...mail }: MailNote) {
    try {
      await new this.models.mail({ _id: id, userId, ...mail }).save();
    } catch (err) {
      if (!isDuplicateKeyError(err)) throw err;
    }
  }

  async openMail(userId: string) {
    return many<MailNote>(
      await this.models.mail.find({ userId, status: 'open' }).sort({ at: -1 }).lean(),
    );
  }

  async findMail(userId: string, id: string) {
    return one<MailNote>(await this.models.mail.findOne({ _id: id, userId }).lean());
  }

  async setMailStatus(userId: string, id: string, status: MailStatus) {
    await this.models.mail.updateOne({ _id: id, userId }, { $set: { status } });
  }
}
