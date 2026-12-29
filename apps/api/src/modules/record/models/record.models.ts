import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../shared/db/schema-helpers.js';
import type { Asset, Card, Job, Note, NoteVersion } from '../domain/types.js';

type Doc<T> = Omit<T, 'id'> & { _id: string };

export interface RecordModels {
  notes: Model<Doc<Note>>;
  versions: Model<Doc<NoteVersion>>;
  assets: Model<Doc<Asset>>;
  jobs: Model<Doc<Job>>;
  cards: Model<Doc<Card>>;
}

export function createRecordModels(conn: Connection): RecordModels {
  const userId = { type: String, required: true };
  const nullable = { type: String, default: null };
  const list = { type: [Schema.Types.Mixed], default: [] };
  // Empty objects and strings inside blocks mean something to the editor, so keep them.
  const options = { ...baseSchemaOptions, minimize: false };

  const note = new Schema(
    {
      _id: idField,
      userId,
      parentNoteId: nullable,
      isFolder: { type: Boolean, default: false },
      goalIds: { type: [String], default: [] },
      revise: { type: Boolean, default: null },
      title: { type: String, default: '' },
      blocks: list,
      order: { type: Number, required: true },
      revision: { type: Number, default: 0 },
    },
    options,
  );
  note.index({ userId: 1, parentNoteId: 1 });

  const version = new Schema(
    {
      _id: idField,
      userId,
      noteId: { type: String, required: true },
      revision: { type: Number, required: true },
      title: { type: String, default: '' },
      blocks: list,
    },
    options,
  );
  version.index({ userId: 1, noteId: 1, _id: -1 });

  const asset = new Schema(
    {
      _id: idField,
      userId,
      noteId: { type: String, required: true },
      mimeType: { type: String, required: true },
      size: { type: Number, required: true },
    },
    options,
  );
  asset.index({ userId: 1, noteId: 1 });

  const job = new Schema(
    {
      _id: idField,
      userId,
      title: { type: String, default: '' },
      targetNoteId: nullable,
      prompt: { type: String, required: true },
      noteIds: { type: [String], default: [] },
      blockIds: { type: [String], default: [] },
      status: { type: String, required: true },
      changes: list,
    },
    options,
  );
  job.index({ userId: 1, _id: -1 });

  const card = new Schema(
    {
      _id: idField,
      userId,
      noteId: { type: String, required: true },
      blockId: nullable,
      type: { type: String, required: true },
      question: { type: String, required: true },
      answer: { type: String, default: '' },
      options: { type: [String], default: [] },
      section: nullable,
      due: { type: Date, required: true },
      memory: { type: Schema.Types.Mixed, default: null },
      introducedAt: { type: Date, default: null },
    },
    options,
  );
  card.index({ userId: 1, noteId: 1 });
  card.index({ userId: 1, due: 1 });

  return {
    notes: conn.model('RecordNote', note, 'record_notes') as unknown as RecordModels['notes'],
    versions: conn.model(
      'RecordNoteVersion',
      version,
      'record_note_versions',
    ) as unknown as RecordModels['versions'],
    assets: conn.model('RecordAsset', asset, 'record_assets') as unknown as RecordModels['assets'],
    jobs: conn.model('RecordJob', job, 'record_jobs') as unknown as RecordModels['jobs'],
    cards: conn.model('RecordCard', card, 'record_cards') as unknown as RecordModels['cards'],
  };
}
