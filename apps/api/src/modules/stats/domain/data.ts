/** Everything the statistics are computed from, as plain values. */
export interface StatsData {
  feelings: {
    at: Date;
    tone: number;
    name: string;
    moment: 'start' | 'day' | 'end';
    untimed: boolean;
    personIds: string[];
    interactionIds: string[];
  }[];
  thoughts: { at: Date }[];
  events: { id: string; at: Date; description: string }[];
  progress: { date: string; goalIds: string[] }[];
  entries: {
    id: string;
    label: string;
    start: Date;
    end: Date | null;
    categoryId: string | null;
    focus: number | null;
    personIds: string[];
    taskIds: string[];
    taskWeights: number[];
    medium: string | null;
    initiatedBy: string[];
  }[];
  interactions: {
    id: string;
    personIds: string[];
    date: string | null;
    start: Date | null;
    end: Date | null;
    medium: string | null;
    initiatedBy: string[];
    timeEntryId: string | null;
  }[];
  people: { id: string; name: string }[];
  mediums: { id: string; name: string }[];
  categories: { id: string; name: string; leisure: boolean }[];
  goals: {
    id: string;
    name: string;
    parentGoalId: string | null;
    categoryId: string | null;
    status: string;
    deadline: string | null;
  }[];
  tasks: {
    id: string;
    name: string;
    goalId: string | null;
    categoryId: string | null;
    kind: string;
    status: string;
    completedAt: Date | null;
  }[];
  scheduled: { taskId: string; date: string; done: boolean }[];
}

export interface DistractionDay {
  date: string;
  trackedSeconds: number;
  visits: { start: Date; end: Date; label: string }[];
}

export interface NoteInfo {
  goalIds: string[];
  updatedAt: Date;
}
