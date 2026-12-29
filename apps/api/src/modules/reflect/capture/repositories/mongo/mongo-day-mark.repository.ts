import type { DateString } from '../../../../../shared/time/dates.js';
import type { DayMark } from '../../domain/types.js';
import type { CaptureModels, DayMarkDoc } from '../../models/capture.models.js';
import type { DayMarkRepository } from '../day-mark.repository.js';

const toMark = ({ userId, date, title, rating, oldScale }: DayMarkDoc): DayMark => ({
  userId,
  date,
  title,
  rating,
  oldScale,
});

export class MongoDayMarkRepository implements DayMarkRepository {
  constructor(private readonly model: CaptureModels['dayMarks']) {}

  async list(userId: string, range?: { from: DateString; to: DateString }): Promise<DayMark[]> {
    const docs = await this.model
      .find({ userId, ...(range && { date: { $gte: range.from, $lte: range.to } }) })
      .sort({ date: -1 })
      .lean<DayMarkDoc[]>();
    return docs.map(toMark);
  }

  async put(id: string, { userId, date, title, rating }: Omit<DayMark, 'oldScale'>) {
    const doc = await this.model
      .findOneAndUpdate(
        { userId, date },
        { $set: { title, rating }, $setOnInsert: { _id: id } },
        { upsert: true, returnDocument: 'after' },
      )
      .lean<DayMarkDoc>();
    return toMark(doc);
  }

  async delete(userId: string, date: DateString): Promise<boolean> {
    return (await this.model.deleteOne({ userId, date })).deletedCount === 1;
  }
}
