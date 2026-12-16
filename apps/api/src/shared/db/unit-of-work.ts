/** An opaque transaction handle. Only the database adapter knows what is inside. */
export interface Tx {
  readonly __brand: 'Tx';
}

export interface UnitOfWork {
  /** Runs `work` in a transaction. It may be retried, so it must have no side effects outside the DB. */
  run<T>(work: (tx: Tx) => Promise<T>): Promise<T>;
}
