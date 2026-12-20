import { z } from 'zod';
import { IdSchema } from './common.js';

/** How an interaction happened. */
export const BuiltInMediumSchema = z.enum(['in_person', 'call', 'video_call', 'text', 'other']);
export type BuiltInMedium = z.infer<typeof BuiltInMediumSchema>;
/** A built-in way, or the id of one the user added. */
export const MediumSchema = z.union([BuiltInMediumSchema, IdSchema]);
export type Medium = z.infer<typeof MediumSchema>;

export const MediumRequestSchema = z.strictObject({ name: z.string().trim().min(1).max(60) });
export type MediumRequest = z.infer<typeof MediumRequestSchema>;

/** A way of interacting that the user added. */
export const MediumResponseSchema = z.object({ id: IdSchema, name: z.string() });
export type MediumResponse = z.infer<typeof MediumResponseSchema>;

export const MediumIdParamsSchema = z.object({ id: IdSchema });

/**
 * Who reached out first: any of the people in the interaction, `me` being the user. Empty when
 * it isn't known.
 */
export const InitiatorsSchema = z
  .array(z.union([z.literal('me'), IdSchema]))
  .max(101)
  .refine((ids) => new Set(ids).size === ids.length, { error: 'ids must be unique' });

export const PersonIdsSchema = z
  .array(IdSchema)
  .max(100)
  .refine((ids) => new Set(ids).size === ids.length, { error: 'ids must be unique' });

/** The fields that make something an interaction, on time entries and on interactions alike. */
export const interactionDetails = {
  medium: MediumSchema.nullable(),
  initiatedBy: InitiatorsSchema,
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
