import { fingerprint } from '../../../shared/ids/fingerprint.js';
import type { Event } from '../domain/types.js';

/** Made from the row itself, so a repeated upload lands on the same one. */
export const eventId = (userId: string, deviceId: string, e: Event): string =>
  fingerprint([userId, deviceId, e.ts, e.t, e.app, e.screen, e.site, e.detail]);
