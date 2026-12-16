import type { Logger } from '../logger.js';

/** Modules add their events here by declaration merging. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface DomainEventMap {}

type EventName = keyof DomainEventMap;
type Handler<K extends EventName> = (payload: DomainEventMap[K]) => Promise<void> | void;

export interface EventBus {
  /** Call only after the transaction that caused the event has committed. */
  publish<K extends EventName>(name: K, payload: DomainEventMap[K]): void;
  subscribe<K extends EventName>(name: K, handler: Handler<K>): void;
}

export class InProcessEventBus implements EventBus {
  private readonly handlers = new Map<
    PropertyKey,
    ((payload: unknown) => Promise<void> | void)[]
  >();

  constructor(private readonly logger: Logger) {}

  publish<K extends EventName>(name: K, payload: DomainEventMap[K]): void {
    for (const handler of this.handlers.get(name) ?? []) {
      queueMicrotask(() => {
        void (async () => {
          try {
            await handler(payload);
          } catch (err) {
            this.logger.error({ err, event: name }, 'event handler failed');
          }
        })();
      });
    }
  }

  subscribe<K extends EventName>(name: K, handler: Handler<K>): void {
    const list = this.handlers.get(name) ?? [];
    list.push(handler as (payload: unknown) => Promise<void> | void);
    this.handlers.set(name, list);
  }
}
