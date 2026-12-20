import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../../shared/db/schema-helpers.js';
import type { CustomMedium, Interaction, Person } from '../domain/types.js';

export type PersonDoc = Omit<Person, 'id'> & { _id: string };
export type InteractionDoc = Omit<Interaction, 'id'> & { _id: string };
export type MediumDoc = Omit<CustomMedium, 'id'> & { _id: string };
/** One per user, keyed by the user's id. */
export type TemplateDoc = { _id: string; template: string; createdAt: Date; updatedAt: Date };

export interface ConnectModels {
  people: Model<PersonDoc>;
  interactions: Model<InteractionDoc>;
  templates: Model<TemplateDoc>;
  mediums: Model<MediumDoc>;
}

export function createConnectModels(conn: Connection): ConnectModels {
  const text = { type: String, default: null };

  const person = new Schema<PersonDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      name: { type: String, required: true },
      group: text,
      from: text,
      metAt: text,
      dob: text,
      document: { type: String, default: '' },
      askNext: { type: [String], default: [] },
    },
    baseSchemaOptions,
  );
  person.index({ userId: 1, name: 1 });

  const interaction = new Schema<InteractionDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      personIds: { type: [String], required: true },
      date: text,
      start: { type: Date, default: null },
      end: { type: Date, default: null },
      summary: text,
      medium: { type: String, default: null },
      initiatedBy: { type: [String], default: [] },
      topic: text,
      reason: text,
      timeEntryId: text,
      source: {
        type: String,
        enum: ['manual', 'whatsapp', 'instagram', 'call_log'],
        required: true,
      },
      externalId: text,
    },
    baseSchemaOptions,
  );
  interaction.index({ userId: 1, start: -1 });
  interaction.index({ userId: 1, date: -1 });
  interaction.index({ userId: 1, personIds: 1 });
  interaction.index(
    { userId: 1, source: 1, externalId: 1 },
    { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } },
  );

  const template = new Schema<TemplateDoc>(
    { _id: idField, template: { type: String, default: '' } },
    baseSchemaOptions,
  );

  const medium = new Schema<MediumDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      name: { type: String, required: true },
    },
    baseSchemaOptions,
  );
  medium.index({ userId: 1 });

  return {
    people: conn.model<PersonDoc>('Person', person, 'people'),
    interactions: conn.model<InteractionDoc>('Interaction', interaction, 'interactions'),
    templates: conn.model<TemplateDoc>('PersonTemplate', template, 'person_templates'),
    mediums: conn.model<MediumDoc>('Medium', medium, 'mediums'),
  };
}
