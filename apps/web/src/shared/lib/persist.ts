import { dehydrate, hydrate, type Query, type QueryClient } from '@tanstack/react-query';

/**
 * Keeps what lists and timers last showed on this device, so that they can be drawn before the
 * server answers. Nothing that fills a text editor is kept: an old copy could be saved back.
 */
const DB = 'lesfric.cache';
const STORE = 'queries';
/** The bundle's address changes with each build, and so may the shape of what was kept. */
const VERSION = import.meta.url;

const COLLECT = ['day', 'categories', 'tasks'];
const CONNECT = ['people', 'interactions', 'mediums', 'stats'];

function kept({ queryKey: [area, what], state, gcTime }: Query): boolean {
  if (state.status !== 'success' || gcTime === 0) return false;
  if (area === 'commit' || area === 'chronicle') return true;
  if (area === 'collect') return COLLECT.includes(what as string);
  if (area === 'capture') return what === 'feeling-types';
  return area === 'connect' && CONNECT.includes(what as string);
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB'));
    };
  });
}

async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => {
        resolve(request.result);
      };
      tx.onabort = () => {
        reject(tx.error ?? new Error('IndexedDB'));
      };
    });
  } finally {
    db.close();
  }
}

/** Forgets everything kept, for when the user signs out. */
export function forget(): void {
  // Without storage the app only loses its head start.
  run('readwrite', (s) => s.clear()).catch(() => undefined);
}

/** Puts back what was kept for this user, then keeps the cache up to date until stopped. */
export function persist(client: QueryClient, userId: string): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let unsubscribe: (() => void) | undefined;

  const save = () => {
    timer = undefined;
    const state = dehydrate(client, { shouldDehydrateQuery: kept });
    run('readwrite', (s) => s.put({ version: VERSION, queries: state.queries }, userId)).catch(
      () => undefined,
    );
  };

  void run('readonly', (s) => s.get(userId))
    .catch(() => undefined)
    .then((found: unknown) => {
      if (stopped) return;
      const saved = found as { version: string; queries: never[] } | undefined;
      // Anything already fetched is newer, and `hydrate` leaves it alone.
      if (saved?.version === VERSION) hydrate(client, { queries: saved.queries, mutations: [] });
      unsubscribe = client.getQueryCache().subscribe(() => {
        timer ??= setTimeout(save, 1000);
      });
    });

  return () => {
    stopped = true;
    clearTimeout(timer);
    unsubscribe?.();
  };
}
