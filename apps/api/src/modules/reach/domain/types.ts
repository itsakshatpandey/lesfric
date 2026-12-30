// Declared here rather than imported, so that the domain stays free of zod and the contracts.

export type Group = 'product' | 'quant' | 'startup' | 'other' | 'services';
export type Cadence = 'hourly' | 'daily';
export type PayBasis = 'reported' | 'likely' | 'unknown' | 'yours';
export type SiteName =
  'amazon' | 'google' | 'apple' | 'uber' | 'atlassian' | 'deshaw' | 'servicenow';

export type Source =
  | { kind: 'greenhouse'; board: string }
  | { kind: 'lever'; site: string }
  | { kind: 'ashby'; board: string }
  | { kind: 'workday'; tenant: string; host: number; site: string }
  | { kind: 'oracle'; host: string; site: string }
  | { kind: 'eightfold'; host: string; domain: string }
  | { kind: 'site'; site: SiteName }
  | { kind: 'manual' };

export type Place = 'india' | 'remote_ok' | 'remote_unclear' | 'abroad' | 'restricted';
export type Stage =
  'new' | 'shortlisted' | 'skipped' | 'applied' | 'test' | 'interview' | 'offer' | 'rejected';
export type Verdict = 'match' | 'maybe' | 'out';
export type Origin =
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

export interface CatalogueEntry {
  name: string;
  source: Source;
  group: Group;
  cadence: Cadence;
  enabled: boolean;
  payLakh?: number;
  payBasis: PayBasis;
  payNote?: string;
  careersUrl?: string;
}

export interface Company {
  id: string;
  name: string;
  group: Group;
  cadence: Cadence;
  payLakh: number | null;
  payBasis: PayBasis;
  payNote: string | null;
  source: Source;
  careersUrl: string | null;
  enabled: boolean;
  favourite: boolean;
  lastCheckedAt: Date | null;
  lastOkAt: Date | null;
  lastError: string | null;
  lastTotal: number | null;
}

export interface Settings {
  gradYear: number;
  maxYears: number;
  cities: string[];
  minSalaryLakh: number | null;
  unknownPay: boolean;
  india: boolean;
  yc: boolean;
  remote: boolean;
  unclearRemote: boolean;
  abroad: boolean;
  rates: { USD: number; EUR: number; GBP: number };
  internships: boolean;
  extraRoles: string[];
  hiddenWords: string[];
  autoResumesPerDay: number;
  resumesPerDay: number;
  scoreCallsPerDay: number;
  followUpDays: number;
  /** Postings older than this are hidden. */
  maxAgeDays: number;
  ntfyTopic: string;
}

export const DEFAULT_SETTINGS: Settings = {
  gradYear: 2027,
  maxYears: 1,
  cities: [],
  minSalaryLakh: 20,
  unknownPay: true,
  india: true,
  yc: true,
  remote: true,
  unclearRemote: true,
  abroad: false,
  rates: { USD: 90, EUR: 100, GBP: 115 },
  internships: false,
  extraRoles: [],
  hiddenWords: [],
  autoResumesPerDay: 3,
  resumesPerDay: 8,
  scoreCallsPerDay: 10,
  followUpDays: 10,
  maxAgeDays: 30,
  ntfyTopic: '',
};

export interface Summary {
  companies: number;
  failed: number;
  found: number;
  added: number;
  changed: number;
  closed: number;
}

export interface Usage {
  date: string;
  scoreCalls: number;
  resumes: number;
  autoResumes: number;
}

export interface ReachStateDoc {
  /** Kept for the scheduled run, which has no request to take it from. */
  timezone: string;
  boards: Record<string, { at: Date | null; error: string | null }>;
  checkingUntil: Date | null;
  lastCheckAt: Date | null;
  lastSummary: Summary | null;
  notes: string[];
  usage: Usage;
  aiPausedUntil: Date | null;
  aiError: string | null;
  /** The rules and companies the stored data was last brought up to. */
  version?: number;
}

export interface Salary {
  min: number | null;
  max: number | null;
  currency: 'INR' | 'USD' | 'EUR' | 'GBP';
  lakhMin: number | null;
  lakhMax: number | null;
  shown: string;
}

export interface Ask {
  any: string[];
  need: 'must' | 'plus' | 'named';
  quote: string;
}

export interface Fit {
  level: 'strong' | 'good' | 'weak';
  wants: string;
  strengths: string[];
  gaps: string[];
  otherSkills: string[];
  years: number | null;
  freshersOk: boolean | null;
  profileHash: string;
  at: Date;
}

export interface Answer {
  field: string | null;
  question: string;
  answer: string | null;
  required: boolean;
  options: string[];
  from: 'saved' | 'profile' | 'drafted' | 'you' | null;
}

export interface YcFacts {
  batch: string;
  oneLiner: string;
  visa: string;
  minExperience: string;
}

export interface Job {
  id: string;
  companyId: string | null;
  companyName: string;
  externalId: string | null;
  /** Ids of the same job posted again, which were merged into this one. */
  otherIds: string[];
  origin: Origin;
  alsoOn: Origin[];
  /** Normalised company and title, to find the same job on another source. */
  key: string;
  place: Place;
  yc: YcFacts | null;
  title: string;
  location: string;
  url: string;
  applyUrl: string;
  description: string | null;
  questions: Answer[] | null;
  postedAt: Date | null;
  salaryText: string | null;
  salary: Salary | null;
  asks: Ask[] | null;
  version: string | null;
  hash: string | null;
  detailAt: Date | null;
  verdict: Verdict;
  reasons: string[];
  fit: Fit | null;
  stage: Stage;
  history: { stage: Stage; at: Date }[];
  note: string;
  skipReason: string | null;
  appliedAt: Date | null;
  resumeId: string | null;
  followUpAt: Date | null;
  firstSeenAt: Date;
  lastSeenAt: Date;
  missing: number;
  closedAt: Date | null;
  announcedAt: Date | null;
}

export interface Contact {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  city: string;
  links: { label: string; url: string }[];
}

export interface Education {
  id: string;
  school: string;
  degree: string;
  dates: string;
  detail: string;
}

export interface Bullet {
  id: string;
  text: string;
}

export interface Item {
  id: string;
  kind: 'experience' | 'project' | 'other';
  title: string;
  organisation: string;
  subtitle: string;
  dates: string;
  stack: string;
  bullets: Bullet[];
}

export interface SkillGroup {
  id: string;
  group: string;
  items: string[];
}

export interface ResumeContent {
  contact: Contact;
  education: Education[];
  items: Item[];
  skills: SkillGroup[];
}

export interface Profile extends ResumeContent {
  answers: { id: string; question: string; answer: string }[];
  skillSet: { name: string; level: 'know' | 'learning' }[];
}

export const EMPTY_PROFILE: Profile = {
  contact: { firstName: '', lastName: '', email: '', phone: '', city: '', links: [] },
  education: [],
  items: [],
  skills: [],
  answers: [],
  skillSet: [],
};

export interface Change {
  kind: 'reworded' | 'dropped' | 'skill';
  bulletId: string | null;
  before: string | null;
  after: string | null;
}

export interface Refused {
  bulletId: string;
  tried: string;
  why: string;
}

export interface Resume {
  id: string;
  jobId: string;
  content: ResumeContent;
  changes: Change[];
  refused: Refused[];
  gaps: string[];
  answers: Answer[];
  pages: number;
  lockedAt: Date | null;
  jobDescription: string | null;
  general: boolean;
}

export type MailStatus = 'open' | 'accepted' | 'dismissed';

export interface MailNote {
  id: string;
  messageId: string;
  jobId: string | null;
  company: string;
  stage: Stage;
  subject: string;
  at: Date;
  status: MailStatus;
}
