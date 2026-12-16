import { z } from 'zod';

export const IdSchema = z.uuid();

/** A real calendar date in `YYYY-MM-DD` form. `z.iso.date()` rejects e.g. 2027-02-30. */
export const DateStringSchema = z.iso.date();

export const IsoDateTimeSchema = z.iso.datetime();

export const PrioritySchema = z.int().min(0);

export const ReorderRequestSchema = z
  .array(z.strictObject({ id: IdSchema, priority: PrioritySchema }))
  .min(1)
  .max(500)
  .refine((items) => new Set(items.map((i) => i.id)).size === items.length, {
    error: 'ids must be unique',
  });
export type ReorderRequest = z.infer<typeof ReorderRequestSchema>;

/** Query strings have no booleans, so accept the two literal spellings. */
export const booleanQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

export const ErrorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  db: z.enum(['up', 'down']),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
