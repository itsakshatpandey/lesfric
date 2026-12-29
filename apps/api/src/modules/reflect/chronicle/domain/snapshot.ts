import type { NewTimeEntry, TimeEntry } from './types.js';

/** Everything an entry holds, without what the database stamps on it. */
export function snapshot(entry: TimeEntry): NewTimeEntry {
  return {
    id: entry.id,
    userId: entry.userId,
    title: entry.title,
    description: entry.description,
    focus: entry.focus,
    start: entry.start,
    end: entry.end,
    taskIds: entry.taskIds,
    taskShares: entry.taskShares,
    categoryId: entry.categoryId,
    personIds: entry.personIds,
    medium: entry.medium,
    initiatedBy: entry.initiatedBy,
    topic: entry.topic,
    reason: entry.reason,
    source: entry.source,
    externalId: entry.externalId,
    reviewState: entry.reviewState,
  };
}
