import type { CategoryResponse, EntryResponse } from '@lesfric/contracts';
import type { Category } from '../domain/types.js';
import type { EntryView } from '../services/entry.service.js';

export function toCategoryResponse(category: Category): CategoryResponse {
  return {
    id: category.id,
    name: category.name,
    color: category.color,
    archived: category.archivedAt !== null,
    autoJournal: category.autoJournal,
    leisure: category.leisure,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
  };
}

export function toEntryResponse(view: EntryView): EntryResponse {
  return {
    id: view.id,
    title: view.title,
    description: view.description,
    focus: view.focus,
    personIds: view.personIds,
    medium: view.medium,
    initiatedBy: view.initiatedBy,
    topic: view.topic,
    reason: view.reason,
    start: view.start.toISOString(),
    end: view.end?.toISOString() ?? null,
    task: view.task && {
      id: view.task.id,
      name: view.task.name,
      goalId: view.task.goalId,
      goalName: view.task.goalName,
      categoryId: view.task.categoryId,
      status: view.task.status,
    },
    tasks: view.tasks.map((t) => ({
      id: t.id,
      name: t.name,
      goalId: t.goalId,
      goalName: t.goalName,
      categoryId: t.categoryId,
      status: t.status,
      shareCategoryId: t.shareCategoryId,
      share: t.share,
    })),
    customShares: view.taskShares !== null,
    categoryId: view.categoryId,
    source: view.source,
    overlaps: view.overlaps,
    createdAt: view.createdAt.toISOString(),
    updatedAt: view.updatedAt.toISOString(),
  };
}
