import type { NewCompany } from '../domain/catalogue.js';
import type {
  Company,
  Job,
  MailNote,
  MailStatus,
  Profile,
  ReachStateDoc,
  Resume,
  Settings,
} from '../domain/types.js';

export type JobHead = Omit<Job, 'description' | 'questions'>;
export type NewJob = Omit<Job, 'id'> & { id: string };
export type JobPatch = Partial<Omit<Job, 'id'>>;

export interface SeenPage {
  url: string;
  lastmod: string;
}

export interface ReachRepository {
  getSettings(userId: string): Promise<Settings | null>;
  saveSettings(userId: string, id: string, settings: Settings): Promise<void>;
  /** Only for the scheduled run, which goes through users one at a time. */
  userIds(): Promise<string[]>;

  /** The user's state, made on first use. */
  state(userId: string, id: string): Promise<ReachStateDoc>;
  patchState(userId: string, patch: Partial<ReachStateDoc>): Promise<void>;
  setBoard(userId: string, name: string, board: { at: Date; error: string | null }): Promise<void>;
  /** True when the lock was free and is now held until `until`. */
  lockCheck(userId: string, now: Date, until: Date): Promise<boolean>;

  listCompanies(userId: string): Promise<Company[]>;
  findCompany(userId: string, id: string): Promise<Company | null>;
  /** Skips names the user already has, and returns how many were added. */
  insertCompanies(userId: string, companies: (NewCompany & { id: string })[]): Promise<number>;
  updateCompany(userId: string, id: string, patch: Partial<NewCompany>): Promise<Company | null>;
  deleteCompany(userId: string, id: string): Promise<boolean>;

  listJobHeads(userId: string): Promise<JobHead[]>;
  findJob(userId: string, id: string): Promise<Job | null>;
  jobsOfCompany(userId: string, companyId: string): Promise<JobHead[]>;
  jobsOfOrigin(userId: string, origin: Job['origin']): Promise<JobHead[]>;
  jobsByKeys(userId: string, keys: string[]): Promise<JobHead[]>;
  /** Whole jobs, a page at a time in id order. */
  jobsAfter(userId: string, afterId: string, limit: number): Promise<Job[]>;
  /** Open `match` and `maybe` jobs not yet acted on, with a description and no fit. */
  fitQueue(userId: string): Promise<JobHead[]>;
  /** False when a job with the same company and external id is already there. */
  insertJob(userId: string, job: NewJob): Promise<boolean>;
  updateJob(userId: string, id: string, patch: JobPatch): Promise<void>;

  getProfile(userId: string): Promise<Profile | null>;
  saveProfile(userId: string, id: string, profile: Partial<Profile>): Promise<void>;

  resumeForJob(userId: string, jobId: string): Promise<Resume | null>;
  findResume(userId: string, id: string): Promise<Resume | null>;
  saveResume(userId: string, resume: Resume): Promise<void>;
  resumeJobIds(userId: string): Promise<string[]>;

  seenPages(userId: string, source: string): Promise<SeenPage[]>;
  markSeen(userId: string, source: string, pages: (SeenPage & { id: string })[]): Promise<void>;

  knownMailIds(userId: string, messageIds: string[]): Promise<string[]>;
  insertMail(userId: string, mail: MailNote): Promise<void>;
  openMail(userId: string): Promise<MailNote[]>;
  findMail(userId: string, id: string): Promise<MailNote | null>;
  setMailStatus(userId: string, id: string, status: MailStatus): Promise<void>;
}
