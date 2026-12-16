export const baseSchemaOptions = {
  versionKey: false,
  timestamps: true,
  strict: 'throw',
} as const;

/** Every schema declares its own string `_id` (an app-generated UUIDv7). */
export const idField = { type: String, required: true } as const;

/** Renames `_id` to `id` on a lean document. */
export function toDomain<T extends { _id: string }>(doc: T): Omit<T, '_id'> & { id: string } {
  const { _id, ...rest } = doc;
  return { id: _id, ...rest };
}

export function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
}
