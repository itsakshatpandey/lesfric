import type {
  GoalReportQuery,
  GoalReportResponse,
  StatRange,
  StatSection,
  StatsResponse,
} from '@lesfric/contracts';
import type { HttpClient } from '../../shared/http/client';

export interface StatsView {
  range: StatRange;
  min: number;
  fade: number;
  asOf: string | null;
}

export interface StatsApi {
  section(section: StatSection, view: StatsView): Promise<StatsResponse>;
  person(id: string, view: StatsView): Promise<StatsResponse>;
  goals(query: GoalReportQuery): Promise<GoalReportResponse>;
}

const query = ({ range, min, fade, asOf }: StatsView) =>
  `range=${range}&min=${String(min)}&fade=${String(fade)}${asOf ? `&asOf=${asOf}` : ''}`;

export const createHttpStatsApi = (http: HttpClient): StatsApi => ({
  section: (section, view) => http.get(`/stats/${section}?${query(view)}`),
  person: (id, view) => http.get(`/stats/person/${id}?${query(view)}`),
  goals: (asked) => http.get(`/stats/goal-report?${new URLSearchParams(asked).toString()}`),
});
