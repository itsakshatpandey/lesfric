import type { DateString } from '../../../../shared/time/dates.js';
import type { DayMark } from '../domain/types.js';

export interface DayMarkRepository {
  list(userId: string, range?: { from: DateString; to: DateString }): Promise<DayMark[]>;
  /** Sets the title and rating. `oldScale` is only kept from an existing mark. */
  put(id: string, mark: Omit<DayMark, 'oldScale'>): Promise<DayMark>;
  delete(userId: string, date: DateString): Promise<boolean>;
}
