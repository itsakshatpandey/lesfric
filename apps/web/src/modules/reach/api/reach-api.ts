import type {
  ReachCompany,
  ReachCompanyInput,
  ReachCompanyPatch,
  ReachJob,
  ReachJobHead,
  ReachJobInput,
  ReachJobPatch,
  ReachProfile,
  ReachPrompt,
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
  ReachPrompt,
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
  /** What to send in a chat to compare the next jobs with the resume, or just one job. */
  comparePrompt(jobId?: string): Promise<ReachPrompt>;
  compareReply(reply: string): Promise<{ done: number }>;
  resumePrompt(jobId: string): Promise<ReachPrompt>;
  /** From a chat's answer, or the resume as it is, without tailoring. */
  makeResume(jobId: string, from: { reply: string } | { plain: true }): Promise<ReachJob>;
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
  importPrompt(text: string): Promise<ReachPrompt>;
  importProfile(text: string, reply: string): Promise<{ draft: ReachProfile; check: string[] }>;
  skills(): Promise<ReachSkills>;
  markSkill(mark: ReachSkillMark): Promise<ReachSkills>;
  settings(): Promise<ReachSettings>;
  saveSettings(settings: ReachSettings): Promise<ReachSettings>;
  suggestions(): Promise<ReachSuggestion[]>;
  answerSuggestion(id: string, answer: { accept: boolean; jobId?: string }): Promise<void>;
}
