import type {
  CalendarResponse,
  CreateScheduledTaskRequest,
  PatchScheduledTaskRequest,
  ScheduledTaskResponse,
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
export type Calendar = CalendarResponse;
export type ScheduledTask = ScheduledTaskResponse;
export type { CreateScheduledTaskRequest, PatchScheduledTaskRequest };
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

  /** A goal's own tasks, or with null the tasks that aren't under any goal. */
  listTasks(goalId: string | null): Promise<Task[]>;
  /** The tasks of a goal and of every goal under it. */
  listSubtreeTasks(goalId: string): Promise<Task[]>;
  createTask(goalId: string | null, input: CreateTaskRequest): Promise<Task>;
  updateTask(id: string, patch: PatchTaskRequest, options?: WriteOptions): Promise<Task>;
  deleteTask(id: string): Promise<void>;
  convertTaskToGoal(id: string): Promise<Goal>;

  /** Every task, under any goal or none. */
  listAllTasks(): Promise<Task[]>;
  /** Every task that isn't completed or cancelled. */
  listOpenTasks(): Promise<Task[]>;
  /** Tasks completed on a local date, including recurring tasks done that day. */
  listCompletedOn(date: string): Promise<Task[]>;
  calendar(from: string, to: string): Promise<Calendar>;
  schedule(input: CreateScheduledTaskRequest): Promise<ScheduledTask>;
  reschedule(id: string, patch: PatchScheduledTaskRequest): Promise<ScheduledTask>;
  unschedule(id: string): Promise<void>;

  listCompletions(taskId: string, from: string, to: string): Promise<CompletionListResponse>;
  complete(taskId: string, date: string): Promise<CompletionResponse>;
  uncomplete(taskId: string, date: string): Promise<void>;
}
