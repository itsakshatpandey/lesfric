import { z } from 'zod';
import { IdSchema } from './common.js';

/** How an interaction happened. */
export const MediumSchema = z.enum(['in_person', 'call', 'video_call', 'text', 'other']);
export type Medium = z.infer<typeof MediumSchema>;

/** Who reached out first. */
export const InitiatorSchema = z.enum(['me', 'them', 'both']);
export type Initiator = z.infer<typeof InitiatorSchema>;

export const PersonIdsSchema = z
  .array(IdSchema)
  .max(100)
  .refine((ids) => new Set(ids).size === ids.length, { error: 'ids must be unique' });

/** The fields that make something an interaction, on time entries and on interactions alike. */
export const interactionDetails = {
  medium: MediumSchema.nullable(),
  initiatedBy: InitiatorSchema.nullable(),
  topic: z
    .string()
    .trim()
    .max(300)
    .transform((v) => v || null)
    .nullable(),
  reason: z
    .string()
    .trim()
    .max(1000)
    .transform((v) => v || null)
    .nullable(),
};
