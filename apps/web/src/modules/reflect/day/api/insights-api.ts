import type {
  AimRequest,
  Decision,
  DecisionRequest,
  Plan,
  PlanRequest,
  WeekReview,
  CalendarResponse,
  CategoryResponse,
  EntryResponse,
  EventResponse,
  FeelingResponse,
  FeelingTypeResponse,
  GoalResponse,
  InteractionResponse,
  OnThisDayResponse,
  PersonResponse,
  PlanResponse,
  ProgressResponse,
  TaskResponse,
  WorriesResponse,
} from '@lesfric/contracts';

/** Everything the insights are computed from, over one range of local dates. */
export interface Records {
  entries: EntryResponse[];
  feelings: FeelingResponse[];
  feelingTypes: FeelingTypeResponse[];
  interactions: InteractionResponse[];
  people: PersonResponse[];
  categories: CategoryResponse[];
  goals: GoalResponse[];
  tasks: TaskResponse[];
  events: EventResponse[];
  plans: PlanResponse[];
  progress: ProgressResponse[];
}

/** Reads across Reflect's modules. Insights have no data of their own. */
export interface InsightsApi {
  /** `from` and `to` are local dates, both included, at most 366 days apart. */
  records(from: string, to: string): Promise<Records>;
  /** At most 100 days. */
  calendar(from: string, to: string): Promise<CalendarResponse>;
  onThisDay(date: string): Promise<OnThisDayResponse>;
  worries(): Promise<WorriesResponse>;
  setOutcome(feelingId: string, outcome: string): Promise<void>;

  /** Pace, aims and decisions for the week the date falls in. */
  week(date: string): Promise<WeekReview>;
  setAim(goalId: string, week: string, aim: AimRequest): Promise<void>;
  plans(): Promise<Plan[]>;
  savePlan(plan: PlanRequest, id?: string): Promise<void>;
  deletePlan(id: string): Promise<void>;
  decide(decision: DecisionRequest): Promise<void>;
  judge(id: Decision['id'], verdict: 'keep' | 'undo'): Promise<void>;
  /** What a plan can be about. */
  entries(from: string, to: string): Promise<EntryResponse[]>;
  choices(): Promise<{ categories: CategoryResponse[]; tasks: TaskResponse[] }>;
  pauseGoal(goalId: string): Promise<void>;
  putOnDay(taskId: string, date: string): Promise<void>;
  dropTask(taskId: string): Promise<void>;
}
