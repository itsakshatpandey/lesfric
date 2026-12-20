import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../../shared/db/schema-helpers.js';
import type {
  CaptureEvent,
  Feeling,
  FeelingType,
  Journal,
  Plan,
  Progress,
  Thought,
} from '../domain/types.js';

export type FeelingTypeDoc = Omit<FeelingType, 'id'> & { _id: string; nameKey: string };
export type FeelingDoc = Omit<Feeling, 'id'> & { _id: string };
export type ThoughtDoc = Omit<Thought, 'id'> & { _id: string };

export type EventDoc = Omit<CaptureEvent, 'id'> & { _id: string };
export type JournalDoc = Omit<Journal, 'id'> & { _id: string };
export type PlanDoc = Omit<Plan, 'id'> & { _id: string };
export type ProgressDoc = Omit<Progress, 'id'> & { _id: string };

export interface CaptureModels {
  events: Model<EventDoc>;
  journals: Model<JournalDoc>;
  plans: Model<PlanDoc>;
  progress: Model<ProgressDoc>;
  feelingTypes: Model<FeelingTypeDoc>;
  feelings: Model<FeelingDoc>;
  thoughts: Model<ThoughtDoc>;
}

export function createCaptureModels(conn: Connection): CaptureModels {
  const user = { type: String, required: true } as const;
  const personIds = { type: [String], default: [] };
  const eventIds = { type: [String], default: [] };
  const interactionIds = { type: [String], default: [] };
  const moment = { type: String, enum: ['start', 'day', 'end'], default: 'day' as const };

  const feelingType = new Schema<FeelingTypeDoc>(
    {
      _id: idField,
      userId: user,
      name: { type: String, required: true },
      /** The name in lower case, so "Joy" and "joy" are the same feeling. */
      nameKey: { type: String, required: true },
      color: { type: String, required: true },
      tone: { type: Number, required: true },
    },
    baseSchemaOptions,
  );
  feelingType.index({ userId: 1, nameKey: 1 }, { unique: true });

  const feeling = new Schema<FeelingDoc>(
    {
      _id: idField,
      userId: user,
      feelingTypeId: { type: String, required: true },
      note: { type: String, default: null },
      outcome: { type: String, default: null },
      at: { type: Date, required: true },
      personIds,
      eventIds,
      interactionIds,
      moment,
    },
    baseSchemaOptions,
  );
  feeling.index({ userId: 1, at: -1 });
  feeling.index({ userId: 1, personIds: 1, at: -1 });
  feeling.index({ userId: 1, feelingTypeId: 1 });

  const thought = new Schema<ThoughtDoc>(
    {
      _id: idField,
      userId: user,
      text: { type: String, required: true },
      at: { type: Date, required: true },
      personIds,
      eventIds,
      interactionIds,
      moment,
    },
    baseSchemaOptions,
  );
  thought.index({ userId: 1, at: -1 });
  thought.index({ userId: 1, personIds: 1, at: -1 });

  const day = { type: String, required: true } as const;
  const text = { type: String, required: true } as const;

  const event = new Schema<EventDoc>(
    { _id: idField, userId: user, description: text, at: { type: Date, required: true } },
    baseSchemaOptions,
  );
  event.index({ userId: 1, at: -1 });

  const journal = new Schema<JournalDoc>(
    { _id: idField, userId: user, categoryId: { type: String, required: true }, date: day, text },
    baseSchemaOptions,
  );
  journal.index({ userId: 1, categoryId: 1, date: -1 }, { unique: true });
  journal.index({ userId: 1, date: -1 });

  const plan = new Schema<PlanDoc>(
    { _id: idField, userId: user, date: day, text },
    baseSchemaOptions,
  );
  plan.index({ userId: 1, date: -1 }, { unique: true });

  const progress = new Schema<ProgressDoc>(
    { _id: idField, userId: user, date: day, text, goalIds: { type: [String], default: [] } },
    baseSchemaOptions,
  );
  progress.index({ userId: 1, date: -1 });
  progress.index({ userId: 1, goalIds: 1, date: -1 });

  return {
    events: conn.model<EventDoc>('CaptureEvent', event, 'events'),
    journals: conn.model<JournalDoc>('Journal', journal, 'journals'),
    plans: conn.model<PlanDoc>('Plan', plan, 'plans'),
    progress: conn.model<ProgressDoc>('Progress', progress, 'progress'),
    feelingTypes: conn.model<FeelingTypeDoc>('FeelingType', feelingType, 'feeling_types'),
    feelings: conn.model<FeelingDoc>('Feeling', feeling, 'feelings'),
    thoughts: conn.model<ThoughtDoc>('Thought', thought, 'thoughts'),
  };
}
