import { createHash } from 'node:crypto';
import type { Profile } from '../domain/types.js';

/** Changes when what a comparison was made from does. */
export const profileHash = (profile: Partial<Profile> | null): string =>
  createHash('sha256')
    .update(
      JSON.stringify([profile?.education, profile?.items, profile?.skills, profile?.skillSet]),
    )
    .digest('hex')
    .slice(0, 16);
