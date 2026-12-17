import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../../shared/db/schema-helpers.js';
import type { Feeling, FeelingType, Thought } from '../domain/types.js';

export type FeelingTypeDoc = Omit<FeelingType, 'id'> & { _id: string; nameKey: string };
export type FeelingDoc = Omit<Feeling, 'id'> & { _id: string };
export type ThoughtDoc = Omit<Thought, 'id'> & { _id: string };

export interface CaptureModels {
  feelingTypes: Model<FeelingTypeDoc>;
  feelings: Model<FeelingDoc>;
  thoughts: Model<ThoughtDoc>;
}

export function createCaptureModels(conn: Connection): CaptureModels {
  const user = { type: String, required: true } as const;
  const personIds = { type: [String], default: [] };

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
      at: { type: Date, required: true },
      personIds,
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
    },
    baseSchemaOptions,
  );
  thought.index({ userId: 1, at: -1 });
  thought.index({ userId: 1, personIds: 1, at: -1 });

  return {
    feelingTypes: conn.model<FeelingTypeDoc>('FeelingType', feelingType, 'feeling_types'),
    feelings: conn.model<FeelingDoc>('Feeling', feeling, 'feelings'),
    thoughts: conn.model<ThoughtDoc>('Thought', thought, 'thoughts'),
  };
}
