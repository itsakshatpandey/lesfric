import { createHash } from 'node:crypto';

/** Says whether two things are the same without keeping them. */
export const fingerprint = (of: unknown): string =>
  createHash('sha1').update(JSON.stringify(of)).digest('base64url');
