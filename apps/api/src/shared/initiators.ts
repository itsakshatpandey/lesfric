import { ValidationError } from './errors/app-error.js';

/** Stands for the user in a list of who reached out. Everyone else is a person id. */
export const ME = 'me';

/**
 * `initiatedBy` as stored. It used to be one of 'me', 'them' or 'both', and records written
 * then are read as the list they meant.
 */
export function readInitiators(stored: unknown, personIds: readonly string[]): string[] {
  // With nobody else there it isn't an interaction.
  if (personIds.length === 0) return [];
  if (Array.isArray(stored)) return [...(stored as string[])];
  if (stored === 'me') return [ME];
  if (stored === 'them') return [...personIds];
  if (stored === 'both') return [ME, ...personIds];
  return [];
}

/**
 * `initiatedBy` after a write. What was sent has to be among the people in the interaction,
 * and what was already there loses whoever has been taken off it.
 */
export function initiatorsAfter(
  sent: string[] | undefined,
  current: readonly string[],
  personIds: readonly string[],
): string[] {
  const among = (id: string) => id === ME || personIds.includes(id);
  if (sent && !sent.every(among)) {
    throw new ValidationError('Only someone in the interaction can have started it', {
      reason: 'INITIATOR_NOT_INCLUDED',
    });
  }
  // With nobody else there it isn't an interaction.
  if (personIds.length === 0) return [];
  return [...(sent ?? current.filter(among))];
}
