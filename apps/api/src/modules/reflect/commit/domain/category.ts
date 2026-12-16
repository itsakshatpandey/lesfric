import type { Goal } from './types.js';

// Not used yet. These are the category rules from ADR-019, ready for when Chronicle
// introduces categories: a goal's category is shared by its whole subtree.

/** A category can only be set on a goal if no ancestor already has one. */
export function canSetCategory(ancestors: readonly Pick<Goal, 'categoryId'>[]): boolean {
  return ancestors.every((a) => a.categoryId == null);
}

/** A moved goal adopts its new parent's category, if the parent has one. */
export function categoryAfterMove(
  newParentCategory: string | null,
  currentCategory: string | null,
): string | null {
  return newParentCategory ?? currentCategory;
}
