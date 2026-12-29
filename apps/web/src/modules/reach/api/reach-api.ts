import type {
  ReachCompany,
  ReachCompanyInput,
  ReachCompanyPatch,
  ReachJob,
  ReachJobHead,
  ReachJobInput,
  ReachJobPatch,
  ReachProfile,
  ReachResume,
  ReachResumePatch,
  ReachSettings,
  ReachSkillMark,
  ReachSkills,
  ReachState,
  ReachSuggestion,
} from '@lesfric/contracts';

export type {
  ReachCompany,
  ReachCompanyInput,
  ReachCompanyPatch,
  ReachJob,
  ReachJobHead,
  ReachJobInput,
  ReachJobPatch,
  ReachProfile,
  ReachResume,
  ReachResumePatch,
  ReachSettings,
  ReachSkillMark,
  ReachSkills,
  ReachState,
  ReachSuggestion,
};

export interface AddedCompany {
  company: ReachCompany;
  roles: number | null;
  message: string | null;
}

export interface ReachApi {
  state(): Promise<ReachState>;
  check(): Promise<ReachState>;
  think(): Promise<ReachState>;
  jobs(): Promise<ReachJobHead[]>;
  job(id: string): Promise<ReachJob>;
  addJob(input: ReachJobInput): Promise<ReachJob>;
  patchJob(id: string, patch: ReachJobPatch): Promise<ReachJob>;
  compare(id: string): Promise<ReachJob>;
  makeResume(jobId: string): Promise<ReachJob>;
  patchResume(id: string, patch: ReachResumePatch): Promise<ReachResume>;
  pdf(resumeId: string): Promise<{ blob: Blob; name: string }>;
  /** The whole profile as it would print. */
  previewPdf(): Promise<{ blob: Blob; name: string }>;
  companies(): Promise<ReachCompany[]>;
  addCompany(input: ReachCompanyInput): Promise<AddedCompany>;
  patchCompany(id: string, patch: ReachCompanyPatch): Promise<ReachCompany>;
  deleteCompany(id: string): Promise<void>;
  addStarters(): Promise<{ added: number }>;
  profile(): Promise<ReachProfile>;
  saveProfile(profile: ReachProfile): Promise<ReachProfile>;
  importProfile(text: string): Promise<{ draft: ReachProfile; check: string[] }>;
  skills(): Promise<ReachSkills>;
  markSkill(mark: ReachSkillMark): Promise<ReachSkills>;
  settings(): Promise<ReachSettings>;
  saveSettings(settings: ReachSettings): Promise<ReachSettings>;
  suggestions(): Promise<ReachSuggestion[]>;
  answerSuggestion(id: string, answer: { accept: boolean; jobId?: string }): Promise<void>;
}
