import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../shared/db/schema-helpers.js';
import type {
  Company,
  Job,
  MailNote,
  Profile,
  ReachStateDoc,
  Resume,
  Settings,
} from '../domain/types.js';

type Doc<T> = Omit<T, 'id'> & { _id: string; userId: string };

export interface ReachModels {
  companies: Model<Doc<Company>>;
  jobs: Model<Doc<Job>>;
  profiles: Model<Doc<Profile>>;
  resumes: Model<Doc<Resume>>;
  settings: Model<Doc<Settings>>;
  states: Model<Doc<ReachStateDoc>>;
  seen: Model<{ _id: string; userId: string; source: string; url: string; lastmod: string }>;
  mail: Model<Doc<MailNote>>;
}

export function createReachModels(conn: Connection): ReachModels {
  const userId = { type: String, required: true };
  const str = { type: String, default: null };
  const num = { type: Number, default: null };
  const date = { type: Date, default: null };
  const mixed = { type: Schema.Types.Mixed, default: null };
  const list = { type: [Schema.Types.Mixed], default: [] };
  const strings = { type: [String], default: [] };
  const text = { type: String, default: '' };
  const options = { ...baseSchemaOptions, minimize: false };

  const company = new Schema(
    {
      _id: idField,
      userId,
      name: { type: String, required: true },
      group: { type: String, required: true },
      cadence: { type: String, required: true },
      payLakh: num,
      payBasis: { type: String, required: true },
      payNote: str,
      source: { type: Schema.Types.Mixed, required: true },
      careersUrl: str,
      enabled: { type: Boolean, required: true },
      favourite: { type: Boolean, default: false },
      lastCheckedAt: date,
      lastOkAt: date,
      lastError: str,
      lastTotal: num,
    },
    options,
  );
  company.index({ userId: 1, name: 1 }, { unique: true });

  const job = new Schema(
    {
      _id: idField,
      userId,
      companyId: str,
      companyName: { type: String, required: true },
      externalId: str,
      otherIds: strings,
      origin: { type: String, required: true },
      alsoOn: strings,
      key: { type: String, required: true },
      place: { type: String, required: true },
      yc: mixed,
      title: { type: String, required: true },
      location: text,
      url: text,
      applyUrl: text,
      description: str,
      questions: { type: Schema.Types.Mixed, default: null },
      postedAt: date,
      salaryText: str,
      salary: mixed,
      asks: mixed,
      version: str,
      hash: str,
      detailAt: date,
      verdict: { type: String, required: true },
      reasons: strings,
      fit: mixed,
      stage: { type: String, required: true },
      history: list,
      note: text,
      skipReason: str,
      appliedAt: date,
      resumeId: str,
      followUpAt: date,
      firstSeenAt: { type: Date, required: true },
      lastSeenAt: { type: Date, required: true },
      missing: { type: Number, default: 0 },
      closedAt: date,
      announcedAt: date,
    },
    options,
  );
  job.index(
    { userId: 1, companyId: 1, externalId: 1 },
    { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } },
  );
  job.index({ userId: 1, stage: 1 });
  job.index({ userId: 1, key: 1 });

  const profile = new Schema(
    {
      _id: idField,
      userId,
      contact: { type: Schema.Types.Mixed, required: true },
      education: list,
      items: list,
      skills: list,
      answers: list,
      skillSet: list,
    },
    options,
  );
  profile.index({ userId: 1 }, { unique: true });

  const resume = new Schema(
    {
      _id: idField,
      userId,
      jobId: { type: String, required: true },
      content: { type: Schema.Types.Mixed, required: true },
      changes: list,
      refused: list,
      gaps: strings,
      answers: list,
      pages: { type: Number, required: true },
      lockedAt: date,
      jobDescription: str,
      general: { type: Boolean, default: false },
    },
    options,
  );
  resume.index({ userId: 1, jobId: 1 });

  const settings = new Schema(
    {
      _id: idField,
      userId,
      gradYear: Number,
      maxYears: Number,
      cities: strings,
      minSalaryLakh: num,
      unknownPay: Boolean,
      india: Boolean,
      yc: Boolean,
      remote: Boolean,
      unclearRemote: Boolean,
      abroad: Boolean,
      rates: Schema.Types.Mixed,
      internships: Boolean,
      extraRoles: strings,
      hiddenWords: strings,
      autoResumesPerDay: Number,
      resumesPerDay: Number,
      scoreCallsPerDay: Number,
      followUpDays: Number,
      maxAgeDays: Number,
      ntfyTopic: text,
    },
    options,
  );
  settings.index({ userId: 1 }, { unique: true });

  const state = new Schema(
    {
      _id: idField,
      userId,
      timezone: { type: String, default: 'Asia/Kolkata' },
      boards: { type: Schema.Types.Mixed, default: {} },
      checkingUntil: date,
      lastCheckAt: date,
      lastSummary: mixed,
      notes: strings,
      usage: {
        type: Schema.Types.Mixed,
        default: () => ({ date: '', scoreCalls: 0, resumes: 0, autoResumes: 0 }),
      },
      aiPausedUntil: date,
      aiError: str,
      version: { type: Number, default: 0 },
    },
    options,
  );
  state.index({ userId: 1 }, { unique: true });

  const seen = new Schema(
    {
      _id: idField,
      userId,
      source: { type: String, required: true },
      url: { type: String, required: true },
      lastmod: text,
    },
    options,
  );
  seen.index({ userId: 1, source: 1, url: 1 }, { unique: true });

  const mail = new Schema(
    {
      _id: idField,
      userId,
      messageId: { type: String, required: true },
      jobId: str,
      company: text,
      stage: { type: String, required: true },
      subject: text,
      at: { type: Date, required: true },
      status: { type: String, required: true },
    },
    options,
  );
  mail.index({ userId: 1, messageId: 1 }, { unique: true });

  const model = <T>(name: string, schema: Schema, collection: string) =>
    conn.model(name, schema, collection) as unknown as Model<T>;
  return {
    companies: model<Doc<Company>>('ReachCompany', company, 'reach_companies'),
    jobs: model<Doc<Job>>('ReachJob', job, 'reach_jobs'),
    profiles: model<Doc<Profile>>('ReachProfile', profile, 'reach_profiles'),
    resumes: model<Doc<Resume>>('ReachResume', resume, 'reach_resumes'),
    settings: model<Doc<Settings>>('ReachSettings', settings, 'reach_settings'),
    states: model<Doc<ReachStateDoc>>('ReachState', state, 'reach_state'),
    seen: model<ReachModels['seen'] extends Model<infer D> ? D : never>(
      'ReachSeen',
      seen,
      'reach_seen',
    ),
    mail: model<Doc<MailNote>>('ReachMail', mail, 'reach_mail'),
  };
}
