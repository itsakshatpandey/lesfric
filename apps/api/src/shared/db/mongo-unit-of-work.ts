import type { ClientSession, Connection } from 'mongoose';
import type { Tx, UnitOfWork } from './unit-of-work.js';

export class MongoUnitOfWork implements UnitOfWork {
  constructor(private readonly conn: Connection) {}

  async run<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    let result: { value: T } | undefined;
    await this.conn.transaction(async (session) => {
      result = { value: await work(session as unknown as Tx) };
    });
    if (!result) throw new Error('Transaction finished without running its work');
    return result.value;
  }
}

/** Only Mongo repositories may call this. */
export function sessionOf(tx?: Tx): ClientSession | undefined {
  return tx as unknown as ClientSession | undefined;
}
