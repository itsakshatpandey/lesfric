import { z } from 'zod';
import { DateStringSchema, IdSchema } from './common.js';

export const PhotoKindSchema = z.enum(['day', 'person', 'interaction', 'goal', 'event']);
export type PhotoKind = z.infer<typeof PhotoKindSchema>;

/** What a picture belongs to. */
export const PhotoQuerySchema = z
  .object({ kind: PhotoKindSchema, targetId: z.string().max(40) })
  .refine(
    ({ kind, targetId }) =>
      (kind === 'day' ? DateStringSchema : IdSchema).safeParse(targetId).success,
    { error: 'targetId must be a date for a day, and an id for anything else' },
  );

/** An upload. `date` is the day a person's or a goal's picture is for; other kinds have their own. */
export const PhotoUploadQuerySchema = z
  .object({
    kind: PhotoKindSchema,
    targetId: z.string().max(40),
    date: DateStringSchema.optional(),
  })
  .refine(
    ({ kind, targetId }) =>
      (kind === 'day' ? DateStringSchema : IdSchema).safeParse(targetId).success,
    { error: 'targetId must be a date for a day, and an id for anything else' },
  );

export const PhotoDayParamsSchema = z.object({ date: DateStringSchema });

export const PhotoIdParamsSchema = z.object({ id: IdSchema });

export interface PhotoResponse {
  id: string;
  kind: PhotoKind;
  targetId: string;
  createdAt: string;
}
