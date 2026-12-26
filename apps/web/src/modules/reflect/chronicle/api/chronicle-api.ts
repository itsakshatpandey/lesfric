import type {
  CategoryResponse,
  CreateCategoryRequest,
  CreateEntryRequest,
  EntryResponse,
  GoalResponse,
  PatchCategoryRequest,
  PatchEntryRequest,
  ResolveOverlapsResponse,
  StartTimerRequest,
  StopTimerRequest,
  TaskResponse,
} from '@lesfric/contracts';

export type Category = CategoryResponse;
export type CategoryColor = Category['color'];
export type Entry = EntryResponse;
export type TaskOption = Pick<TaskResponse, 'id' | 'name' | 'goalId' | 'goalName' | 'categoryId'>;
export type GoalOption = Pick<GoalResponse, 'id' | 'name' | 'parentGoalId' | 'categoryId'>;
export type {
  CreateCategoryRequest,
  CreateEntryRequest,
  PatchCategoryRequest,
  PatchEntryRequest,
  StartTimerRequest,
  StopTimerRequest,
};

export interface ChronicleApi {
  listCategories(): Promise<Category[]>;
  createCategory(input: CreateCategoryRequest): Promise<Category>;
  updateCategory(id: string, patch: PatchCategoryRequest): Promise<Category>;
  deleteCategory(id: string): Promise<void>;

  /** Entries covering any part of the local dates `from`..`to`, newest first. */
  listEntries(from: string, to: string): Promise<Entry[]>;
  createEntry(input: CreateEntryRequest): Promise<Entry>;
  updateEntry(id: string, patch: PatchEntryRequest): Promise<Entry>;
  deleteEntry(id: string): Promise<void>;
  /** Cuts an entry in two at the instant `at`. */
  splitEntry(id: string, at: string): Promise<Entry[]>;
  resolveOverlaps(keepId: string): Promise<ResolveOverlapsResponse>;
  undoResolve(undoId: string): Promise<void>;

  getTimer(): Promise<Entry | null>;
  startTimer(input: StartTimerRequest): Promise<Entry>;
  stopTimer(input: StopTimerRequest): Promise<Entry>;
  discardTimer(): Promise<void>;

  /** Tasks an entry can be linked to: everything that isn't completed or cancelled. */
  listOpenTasks(): Promise<TaskOption[]>;
  /** Goals a new task can be created under. */
  listGoals(): Promise<GoalOption[]>;
  /** Sets the category of a goal and everything below it. */
  setGoalCategory(goalId: string, categoryId: string | null): Promise<void>;
}
