import type {
  ApplyJobRequest,
  ApplyJobResponse,
  CreateJobRequest,
  CreateNoteRequest,
  JobResponse,
  NoteBlock,
  NoteChange,
  NoteDeleteStrategy,
  NoteResponse,
  NoteSummary,
  NoteVersionResponse,
  PatchNoteRequest,
} from '@lesfric/contracts';

export type Note = NoteResponse;
export type Job = JobResponse;
export type { NoteBlock, NoteChange, NoteDeleteStrategy, NoteSummary, NoteVersionResponse };

export interface RecordApi {
  listNotes(): Promise<NoteSummary[]>;
  getNote(id: string): Promise<Note>;
  createNote(input: CreateNoteRequest): Promise<Note>;
  updateNote(id: string, patch: PatchNoteRequest): Promise<Note>;
  deleteNote(id: string, strategy: NoteDeleteStrategy): Promise<void>;
  listVersions(noteId: string): Promise<NoteVersionResponse[]>;
  uploadImage(noteId: string, file: File): Promise<string>;
  getImage(id: string): Promise<Blob>;
  exportPdf(noteId: string, children: boolean): Promise<Blob>;

  listJobs(): Promise<Job[]>;
  getJob(id: string): Promise<Job>;
  createJob(input: CreateJobRequest): Promise<Job>;
  applyJob(id: string, input: ApplyJobRequest): Promise<ApplyJobResponse>;
  replyToJob(id: string, reply: string): Promise<Job>;
  discardJob(id: string): Promise<void>;
}
