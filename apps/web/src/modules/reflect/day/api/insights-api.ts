import type {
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
}
