import { sessionOf } from '../../../../../shared/db/mongo-unit-of-work.js';
import { toDomain } from '../../../../../shared/db/schema-helpers.js';
import type { Tx } from '../../../../../shared/db/unit-of-work.js';
import type { OverlapUndo } from '../../domain/types.js';
import type { OverlapUndoDoc, OverlapUndoModel } from '../../models/overlap-undo.model.js';
import type { OverlapUndoRepository } from '../overlap-undo.repository.js';

export class MongoOverlapUndoRepository implements OverlapUndoRepository {
  constructor(private readonly model: OverlapUndoModel) {}

  async create(undo: OverlapUndo, tx: Tx): Promise<void> {
    const { id, ...fields } = undo;
    await this.model.create([{ _id: id, ...fields }], { session: sessionOf(tx) });
  }

  async take(userId: string, id: string, tx: Tx): Promise<OverlapUndo | null> {
    const doc = await this.model
      .findOneAndDelete({ _id: id, userId })
      .session(sessionOf(tx) ?? null)
      .lean<OverlapUndoDoc>();
    return doc ? toDomain(doc) : null;
  }
}
