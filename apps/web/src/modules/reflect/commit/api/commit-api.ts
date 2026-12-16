import type {
  CompletionListResponse,
  CompletionResponse,
  CreateGoalRequest,
  CreateTaskRequest,
  DeleteStrategy,
  GoalResponse,
  GoalTreeNodeResponse,
  PatchGoalRequest,
  PatchTaskRequest,
  TaskResponse,
} from '@lesfric/contracts';

export type Goal = GoalResponse;
export type GoalTree = GoalTreeNodeResponse;
export type Task = TaskResponse;
export type TaskStatus = Task['status'];
export type GoalStatus = Goal['status'];
export type {
  CompletionListResponse as CompletionHistory,
  CreateGoalRequest,
  CreateTaskRequest,
  DeleteStrategy,
  PatchGoalRequest,
  PatchTaskRequest,
};

export interface WriteOptions {
  /** Pull later deadlines in instead of rejecting the change. */
  clamp?: boolean;
}

export interface CommitApi {
  listGoals(filter?: { isRoot?: boolean }): Promise<Goal[]>;
  getGoal(id: string): Promise<Goal>;
  /** The goal with everything below it, tasks included. */
  getTree(id: string): Promise<GoalTree>;
  createGoal(input: CreateGoalRequest): Promise<Goal>;
  updateGoal(id: string, patch: PatchGoalRequest, options?: WriteOptions): Promise<Goal>;
  deleteGoal(id: string, strategy: DeleteStrategy): Promise<void>;
  convertGoalToTask(id: string): Promise<Task>;

  listTasks(goalId: string): Promise<Task[]>;
  createTask(goalId: string, input: CreateTaskRequest): Promise<Task>;
  updateTask(id: string, patch: PatchTaskRequest, options?: WriteOptions): Promise<Task>;
  deleteTask(id: string): Promise<void>;
  convertTaskToGoal(id: string): Promise<Goal>;

  listCompletions(taskId: string, from: string, to: string): Promise<CompletionListResponse>;
  complete(taskId: string, date: string): Promise<CompletionResponse>;
  uncomplete(taskId: string, date: string): Promise<void>;
}
