import { z } from 'zod';
import { IdSchema, IsoDateTimeSchema } from './common.js';

/** Some boards have a dot, e.g. Abnormal.ai. */
const Slug = z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$/);
const Text = (max: number) => z.string().trim().max(max);
const HttpsUrl = z.url({ protocol: /^https$/ }).max(2000);

export const ReachSourceSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('greenhouse'), board: Slug }),
  z.strictObject({ kind: z.literal('lever'), site: Slug }),
  z.strictObject({ kind: z.literal('ashby'), board: Slug }),
  z.strictObject({
    kind: z.literal('workday'),
    tenant: Slug,
    host: z.int().min(1).max(999),
    site: Slug,
  }),
  z.strictObject({
    kind: z.literal('oracle'),
    host: z.string().regex(/^[a-z0-9.-]{1,120}\.oraclecloud\.com$/),
    site: Slug,
  }),
  z.strictObject({
    kind: z.literal('eightfold'),
    host: z.string().regex(/^[a-z0-9.-]{1,120}$/),
    domain: z.string().regex(/^[a-z0-9.-]{1,120}$/),
  }),
  z.strictObject({
    kind: z.literal('site'),
    site: z.enum(['amazon', 'google', 'apple', 'uber', 'atlassian', 'deshaw', 'servicenow']),
  }),
  z.strictObject({ kind: z.literal('manual') }),
]);
export type ReachSource = z.infer<typeof ReachSourceSchema>;

export const ReachGroupSchema = z.enum(['product', 'quant', 'startup', 'other', 'services']);
export type ReachGroup = z.infer<typeof ReachGroupSchema>;
export const ReachPlaceSchema = z.enum([
  'india',
  'remote_ok',
  'remote_unclear',
  'abroad',
  'restricted',
]);
export type ReachPlace = z.infer<typeof ReachPlaceSchema>;
export const ReachPayBasisSchema = z.enum(['reported', 'likely', 'unknown', 'yours']);
export type ReachPayBasis = z.infer<typeof ReachPayBasisSchema>;
export const ReachStageSchema = z.enum([
  'new',
  'shortlisted',
  'skipped',
  'applied',
  'test',
  'interview',
  'offer',
  'rejected',
]);
export type ReachStage = z.infer<typeof ReachStageSchema>;
export const ReachVerdictSchema = z.enum(['match', 'maybe', 'out']);
export type ReachVerdict = z.infer<typeof ReachVerdictSchema>;

export const ReachCompanyInputSchema = z.strictObject({
  name: Text(120).min(1),
  /** A careers link. The server works out the feed from it. */
  careersUrl: HttpsUrl,
  group: ReachGroupSchema.default('product'),
});
export type ReachCompanyInput = z.infer<typeof ReachCompanyInputSchema>;

export const ReachCompanyPatchSchema = z
  .strictObject({
    name: Text(120).min(1),
    careersUrl: HttpsUrl,
    group: ReachGroupSchema,
    cadence: z.enum(['hourly', 'daily']),
    enabled: z.boolean(),
    favourite: z.boolean(),
    /** The user's own figure. Null goes back to the catalogue's. */
    payLakh: z.number().min(0).max(1000).nullable(),
  })
  .partial();
export type ReachCompanyPatch = z.infer<typeof ReachCompanyPatchSchema>;

export const ReachJobInputSchema = z.strictObject({
  url: HttpsUrl,
  title: Text(200).optional(),
  company: Text(120).optional(),
  location: Text(200).optional(),
  description: z.string().max(20_000).optional(),
});
export type ReachJobInput = z.infer<typeof ReachJobInputSchema>;

export const ReachJobPatchSchema = z
  .strictObject({
    stage: ReachStageSchema,
    note: z.string().max(5000),
    /** Pasted by the user, for jobs whose feed gave none. Refused when the feed supplies it. */
    description: z.string().max(20_000),
    skipReason: Text(200).nullable(),
    followUpAt: IsoDateTimeSchema.nullable(),
  })
  .partial();
export type ReachJobPatch = z.infer<typeof ReachJobPatchSchema>;

export const ReachItemSchema = z.strictObject({
  id: IdSchema,
  kind: z.enum(['experience', 'project', 'other']),
  title: Text(200).min(1),
  organisation: Text(200),
  subtitle: Text(200),
  dates: Text(80),
  stack: Text(400),
  bullets: z.array(z.strictObject({ id: IdSchema, text: Text(600).min(1) })).max(12),
});
export type ReachItem = z.infer<typeof ReachItemSchema>;

export const ReachProfileSchema = z.strictObject({
  contact: z.strictObject({
    firstName: Text(80),
    lastName: Text(80),
    email: Text(200),
    phone: Text(40),
    city: Text(120),
    links: z.array(z.strictObject({ label: Text(40), url: HttpsUrl })).max(8),
  }),
  education: z
    .array(
      z.strictObject({
        id: IdSchema,
        school: Text(200),
        degree: Text(200),
        dates: Text(80),
        detail: Text(200),
      }),
    )
    .max(5),
  items: z.array(ReachItemSchema).max(30),
  skills: z
    .array(
      z.strictObject({ id: IdSchema, group: Text(80), items: z.array(Text(80).min(1)).max(40) }),
    )
    .max(15),
  /** Answers to form questions, reused next time. */
  answers: z
    .array(z.strictObject({ id: IdSchema, question: Text(500).min(1), answer: Text(3000) }))
    .max(200),
});
export type ReachProfile = z.infer<typeof ReachProfileSchema>;

/** Skills the user has beyond what the resume shows. Null removes the entry. */
export const ReachSkillMarkSchema = z.strictObject({
  name: Text(60).min(1),
  level: z.enum(['know', 'learning']).nullable(),
});
export type ReachSkillMark = z.infer<typeof ReachSkillMarkSchema>;

/** What an AI chat answered, pasted by the user. */
const Reply = z.string().min(2).max(300_000);
export const ReachReplySchema = z.strictObject({ reply: Reply });

export const ReachImportSchema = z.strictObject({
  text: z.string().min(100).max(30_000),
  reply: Reply.optional(),
});

export const ReachMakeResumeSchema = z.strictObject({
  /** A chat's answer to the job's prompt. */
  reply: Reply.optional(),
  /** The full resume, without asking any AI. */
  plain: z.boolean().optional(),
});
export type ReachMakeResume = z.infer<typeof ReachMakeResumeSchema>;

/** A prompt to take to an AI chat. */
export interface ReachPrompt {
  prompt: string;
  /** Jobs it covers. */
  jobs: number;
}

export const ReachSettingsSchema = z.strictObject({
  gradYear: z.int().min(2024).max(2035).default(2027),
  maxYears: z.int().min(0).max(10).default(1),
  cities: z.array(Text(60).min(1)).max(30).default([]),
  minSalaryLakh: z.number().min(0).max(500).nullable().default(20),
  unknownPay: z.boolean().default(true),
  /** Which searches are on. */
  india: z.boolean().default(true),
  yc: z.boolean().default(true),
  remote: z.boolean().default(true),
  unclearRemote: z.boolean().default(true),
  /** On-site jobs outside India. */
  abroad: z.boolean().default(false),
  rates: z
    .strictObject({
      USD: z.number().positive(),
      EUR: z.number().positive(),
      GBP: z.number().positive(),
    })
    .default({ USD: 90, EUR: 100, GBP: 115 }),
  internships: z.boolean().default(false),
  extraRoles: z.array(Text(60).min(2)).max(30).default([]),
  hiddenWords: z.array(Text(60).min(2)).max(50).default([]),
  autoResumesPerDay: z.int().min(0).max(10).default(3),
  resumesPerDay: z.int().min(0).max(30).default(8),
  scoreCallsPerDay: z.int().min(0).max(40).default(10),
  followUpDays: z.int().min(1).max(60).default(10),
  /** Postings older than this are hidden. */
  maxAgeDays: z.int().min(1).max(365).default(30),
  /** A private ntfy.sh topic for phone notifications. Empty is off. */
  ntfyTopic: z
    .string()
    .regex(/^[A-Za-z0-9_-]{16,64}$/)
    .or(z.literal(''))
    .default(''),
});
export type ReachSettings = z.infer<typeof ReachSettingsSchema>;

export const ReachResumeContentSchema = z.strictObject({
  contact: ReachProfileSchema.shape.contact,
  education: ReachProfileSchema.shape.education,
  items: ReachProfileSchema.shape.items,
  skills: ReachProfileSchema.shape.skills,
});
export type ReachResumeContent = z.infer<typeof ReachResumeContentSchema>;

export const ReachAnswerSchema = z.strictObject({
  /** The form's own field name when the feed gives one. */
  field: z.string().max(200).nullable(),
  question: Text(500),
  answer: Text(3000).nullable(),
  required: z.boolean(),
  options: z.array(z.string().max(300)).max(300),
  from: z.enum(['saved', 'profile', 'drafted', 'you']).nullable(),
});
export type ReachAnswer = z.infer<typeof ReachAnswerSchema>;

export const ReachResumePatchSchema = z
  .strictObject({ content: ReachResumeContentSchema, answers: z.array(ReachAnswerSchema).max(100) })
  .partial();
export type ReachResumePatch = z.infer<typeof ReachResumePatchSchema>;

export const ReachMailSchema = z.strictObject({
  messages: z
    .array(
      z.strictObject({
        id: z.string().min(1).max(200),
        from: z.string().max(300),
        subject: z.string().max(500),
        at: IsoDateTimeSchema,
        text: z.string().max(12_000),
      }),
    )
    .max(50),
});
export type ReachMail = z.infer<typeof ReachMailSchema>;

export const ReachSuggestionAnswerSchema = z.strictObject({
  accept: z.boolean(),
  /** Which role, when the company has several and the mail didn't say. */
  jobId: IdSchema.optional(),
});

// Responses. Dates are ISO strings.

export interface ReachCompany {
  id: string;
  name: string;
  group: ReachGroup;
  cadence: 'hourly' | 'daily';
  payLakh: number | null;
  payBasis: ReachPayBasis;
  payNote: string | null;
  source: ReachSource;
  careersUrl: string | null;
  enabled: boolean;
  favourite: boolean;
  lastCheckedAt: string | null;
  lastOkAt: string | null;
  lastError: string | null;
  lastTotal: number | null;
}

export type ReachOrigin =
  | 'feed'
  | 'yc'
  | 'himalayas'
  | 'remoteok'
  | 'remotive'
  | 'jobicy'
  | 'wwr'
  | 'hackernews'
  | 'adzuna'
  | 'map'
  | 'link'
  | 'mail';

export interface ReachSalary {
  min: number | null;
  max: number | null;
  currency: 'INR' | 'USD' | 'EUR' | 'GBP';
  lakhMin: number | null;
  lakhMax: number | null;
  shown: string;
}

export interface ReachAsk {
  any: string[];
  need: 'must' | 'plus' | 'named';
  quote?: string;
}

export interface ReachFit {
  level: 'strong' | 'good' | 'weak';
  wants: string;
  strengths: string[];
  gaps: string[];
  otherSkills: string[];
  years: number | null;
  freshersOk: boolean | null;
  /** The profile or skill set has changed since this was compared. */
  stale: boolean;
}

export interface ReachJobHead {
  id: string;
  companyId: string | null;
  companyName: string;
  origin: ReachOrigin;
  alsoOn: ReachOrigin[];
  place: ReachPlace;
  yc: { batch: string; oneLiner: string; visa: string } | null;
  title: string;
  location: string;
  url: string;
  applyUrl: string;
  postedAt: string | null;
  salary: ReachSalary | null;
  /** Null when there is no description to read. */
  asks: ReachAsk[] | null;
  verdict: ReachVerdict;
  reasons: string[];
  fit: ReachFit | null;
  stage: ReachStage;
  skipReason: string | null;
  appliedAt: string | null;
  followUpAt: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  closedAt: string | null;
  group: ReachGroup | null;
  /** One of the companies wanted first: big tech, banks, trading firms and favourites. */
  top: boolean;
  payLakh: number | null;
  payBasis: ReachPayBasis;
  payNote: string | null;
  hasResume: boolean;
}

export interface ReachResumeChange {
  kind: 'reworded' | 'dropped' | 'skill';
  bulletId: string | null;
  before: string | null;
  after: string | null;
}

export interface ReachResume {
  id: string;
  jobId: string;
  content: ReachResumeContent;
  changes: ReachResumeChange[];
  refused: { bulletId: string; tried: string; why: string }[];
  gaps: string[];
  answers: ReachAnswer[];
  pages: number;
  lockedAt: string | null;
  jobDescription: string | null;
  /** The full profile, used because no resume was made for the job. */
  general: boolean;
  /** Required skills of the job that this version doesn't show. */
  notShown: string[];
}

export interface ReachJob extends ReachJobHead {
  description: string | null;
  note: string;
  questions: ReachAnswer[] | null;
  history: { stage: ReachStage; at: string }[];
  resume: ReachResume | null;
}

export interface ReachSkills {
  skills: { name: string; area: string; after: string | null }[];
  onResume: string[];
  skillSet: { name: string; level: 'know' | 'learning' }[];
}

export interface ReachSummary {
  companies: number;
  failed: number;
  found: number;
  added: number;
  changed: number;
  closed: number;
}

export interface ReachState {
  checking: boolean;
  lastCheckAt: string | null;
  lastSummary: ReachSummary | null;
  /** How far the first pass through the companies has got, until it is done. */
  firstLook: { read: number; total: number } | null;
  /** Things worth a line, such as a service that refused requests. */
  notes: string[];
  ai: {
    enabled: boolean;
    pausedUntil: string | null;
    error: string | null;
    waiting: number;
    usage: { date: string; scoreCalls: number; resumes: number; autoResumes: number };
  };
  failing: number;
  profileReady: boolean;
}

export interface ReachSuggestion {
  id: string;
  jobId: string | null;
  company: string;
  title: string | null;
  stage: ReachStage;
  subject: string;
  at: string;
  choices: { jobId: string; title: string }[];
}
