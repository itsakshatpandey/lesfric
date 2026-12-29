import type {
  Plan,
  PlanRequest,
  TargetRequest,
  ThoughtResponse,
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
  thoughts: ThoughtResponse[];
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

  /** Targets, time and people for the week the date falls in. */
  week(date: string): Promise<WeekReview>;
  setTarget(id: string, week: string, target: TargetRequest): Promise<void>;
  removeTarget(id: string, week: string): Promise<void>;
  /** Saves a category's plan in words. An empty text takes it away. */
  writePlan(categoryId: string, week: string, text: string): Promise<void>;
  dismissOffer(id: string, week: string): Promise<void>;
  finishReview(week: string): Promise<void>;
  /** Time lost to each distraction, most first. */
  distractions(from: string, to: string): Promise<{ label: string; minutes: number }[]>;
  plans(): Promise<Plan[]>;
  savePlan(plan: PlanRequest, id?: string): Promise<void>;
  deletePlan(id: string): Promise<void>;
  /** What a plan can be about. */
  entries(from: string, to: string): Promise<EntryResponse[]>;
  choices(): Promise<{ categories: CategoryResponse[]; tasks: TaskResponse[] }>;
  putOnDay(taskId: string, date: string): Promise<void>;
  dropTask(taskId: string): Promise<void>;
}
