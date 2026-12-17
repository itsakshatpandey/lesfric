import { z } from 'zod';
import { IdSchema, IsoDateTimeSchema } from './common.js';
import { PersonIdsSchema } from './people-links.js';

// The user's own list of feelings

const feelingTypeFields = {
  name: z.string().trim().min(1).max(60),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, { error: 'a colour like #7f9f74' })
    .transform((v) => v.toLowerCase()),
  /** From -2 (bad) to 2 (good). It is what mood statistics average. */
  tone: z.int().min(-2).max(2),
};

export const CreateFeelingTypeRequestSchema = z.strictObject(feelingTypeFields);
export type CreateFeelingTypeRequest = z.infer<typeof CreateFeelingTypeRequestSchema>;

export const PatchFeelingTypeRequestSchema = z
  .strictObject(feelingTypeFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' });
export type PatchFeelingTypeRequest = z.infer<typeof PatchFeelingTypeRequestSchema>;

export const FeelingTypeResponseSchema = z.object({
  id: IdSchema,
  name: z.string(),
  color: z.string(),
  tone: z.number(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type FeelingTypeResponse = z.infer<typeof FeelingTypeResponseSchema>;

// Feelings

const feelingFields = {
  feelingTypeId: IdSchema,
  note: z
    .string()
    .trim()
    .max(5000)
    .transform((v) => v || null)
    .nullable(),
  at: IsoDateTimeSchema,
  personIds: PersonIdsSchema,
};

export const CreateFeelingRequestSchema = z
  .strictObject(feelingFields)
  .partial()
  .required({ feelingTypeId: true });
export type CreateFeelingRequest = z.infer<typeof CreateFeelingRequestSchema>;

export const PatchFeelingRequestSchema = z
  .strictObject(feelingFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' });
export type PatchFeelingRequest = z.infer<typeof PatchFeelingRequestSchema>;

export const FeelingResponseSchema = z.object({
  id: IdSchema,
  feelingTypeId: IdSchema,
  note: z.string().nullable(),
  at: IsoDateTimeSchema,
  personIds: z.array(IdSchema),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type FeelingResponse = z.infer<typeof FeelingResponseSchema>;

// Thoughts

const thoughtFields = {
  text: z.string().trim().min(1).max(10_000),
  at: IsoDateTimeSchema,
  personIds: PersonIdsSchema,
};

export const CreateThoughtRequestSchema = z
  .strictObject(thoughtFields)
  .partial()
  .required({ text: true });
export type CreateThoughtRequest = z.infer<typeof CreateThoughtRequestSchema>;

export const PatchThoughtRequestSchema = z
  .strictObject(thoughtFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'at least one field is required' });
export type PatchThoughtRequest = z.infer<typeof PatchThoughtRequestSchema>;

export const ThoughtResponseSchema = z.object({
  id: IdSchema,
  text: z.string(),
  at: IsoDateTimeSchema,
  personIds: z.array(IdSchema),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type ThoughtResponse = z.infer<typeof ThoughtResponseSchema>;

// Listing thoughts and feelings

export const CaptureListQuerySchema = z.strictObject({ personId: IdSchema.optional() });
export type CaptureListQuery = z.infer<typeof CaptureListQuerySchema>;

export const CaptureIdParamsSchema = z.object({ id: IdSchema });
