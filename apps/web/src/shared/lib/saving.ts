import {
  useMutation,
  useMutationState,
  useQueryClient,
  type Mutation,
  type QueryClient,
} from '@tanstack/react-query';
import { showAhead, withFields, without, type Change } from './cache';

/**
 * Saving without making anyone wait. What is new or changed shows on screen at once, marked as
 * not saved, and the tray in the shell reports what the server refused.
 */

const NEW = 'unsaved:';
/** The id of a thing that only exists on this screen so far: the server knows nothing of it. */
export const newId = (mutationId: number): string => `${NEW}${String(mutationId)}`;
export const isNew = (id: string): boolean => id.startsWith(NEW);

/** What a new thing turned out to be called, so it isn't shown twice once it is read back. */
class Sent {
  id: string | undefined;
}

const unsettled = (m: Mutation) =>
  m.state.status === 'pending' || m.state.status === 'error';

/** Reads everything again, unless a later change is on its way: a read now would hide that one. */
function settle(client: QueryClient): void {
  const ahead = client.isMutating({ predicate: (m) => m.meta?.['ahead'] === true });
  if (ahead <= 1) void client.invalidateQueries();
}

/**
 * A write whose outcome shows before the server answers. If it fails that is undone, and the tray
 * says so under `label`.
 */
export function useInstant<V, R>(
  label: string,
  send: (input: V) => Promise<R>,
  change: (input: V) => Change,
) {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ['save', label, 'instant'],
    meta: { ahead: true, name: () => label },
    // In the order they were made, or an older one could land last.
    scope: { id: `instant:${label}` },
    gcTime: Infinity,
    mutationFn: send,
    onMutate: (input: V) => showAhead(client, change(input)),
    onSettled: () => {
      settle(client);
    },
  });
}

interface Saver<C, P, R> {
  /** Groups the unsaved things of a list: see `useWithNew`. */
  kind: string;
  /** What to call one in the tray when it has no name of its own. */
  label: string;
  nameOf?: (input: C | P) => string | null | undefined;
  create?: (input: C) => Promise<R>;
  update?: (id: string, patch: P) => Promise<R>;
  remove?: (id: string) => Promise<unknown>;
  /** What a patch looks like on screen, where that isn't simply its own fields. */
  shows?: (patch: P) => object;
  /** Called with what was saved, once it is on screen. */
  done?: (saved: R) => void;
}

const none = () => Promise.reject(new Error('Not supported'));

/**
 * Adds, changes and removes one kind of thing in the background. The form that asked can close
 * straight away: these carry on without it.
 */
export function useSaver<C, P, R>(o: Saver<C, P, R>) {
  const client = useQueryClient();
  const name = (input: C | P) => o.nameOf?.(input)?.trim().split('\n')[0] ?? o.label;

  const add = useMutation({
    mutationKey: ['save', o.kind, 'new'],
    meta: { name },
    gcTime: Infinity,
    mutationFn: (input: C) => (o.create ? o.create(input) : none()),
    onMutate: () => new Sent(),
    // It stays marked until the real one has been read and can take its place.
    onSuccess: async (saved, _input, sent) => {
      sent.id = (saved as { id?: string } | undefined)?.id;
      await client.invalidateQueries();
      o.done?.(saved);
    },
  });
  const edit = useMutation({
    mutationKey: ['save', o.kind, 'edit'],
    meta: { ahead: true, name: (v: { patch: P }) => name(v.patch) },
    // In the order they were made, or an older change could land last.
    scope: { id: `edit:${o.kind}` },
    gcTime: Infinity,
    mutationFn: (v: { id: string; patch: P }) => (o.update ? o.update(v.id, v.patch) : none()),
    onMutate: (v) => showAhead(client, withFields(v.id, o.shows?.(v.patch) ?? (v.patch as object))),
    onSuccess: (saved) => o.done?.(saved),
    onSettled: () => {
      settle(client);
    },
  });
  const remove = useMutation({
    mutationKey: ['save', o.kind, 'remove'],
    meta: { ahead: true, name: () => `Deleting ${o.label.toLowerCase()}` },
    gcTime: Infinity,
    mutationFn: (id: string) => (o.remove ? o.remove(id) : none()),
    onMutate: (id) => showAhead(client, without(id)),
    onSettled: () => {
      settle(client);
    },
  });
  return {
    add: (input: C) => {
      add.mutate(input);
    },
    edit: (id: string, patch: P) => {
      edit.mutate({ id, patch });
    },
    remove: (id: string) => {
      remove.mutate(id);
    },
  };
}

/** Something new that the server doesn't have yet. */
export interface New<V> {
  id: string;
  input: V;
  at: string;
  /** Its real id, once it is saved. */
  sent: Sent | undefined;
}

/** The new things of a kind, newest first. */
export function useNew<V>(kind: string): New<V>[] {
  const waiting = useMutationState({
    filters: { mutationKey: ['save', kind, 'new'], predicate: unsettled },
    select: (m: Mutation) => ({
      id: newId(m.mutationId),
      input: m.state.variables as V,
      at: new Date(m.state.submittedAt).toISOString(),
      sent: m.state.context as Sent | undefined,
    }),
  });
  return waiting.toReversed();
}

/** A list as the server has it, with the unsaved things that belong in it. */
// The cache doesn't know what was sent under a kind, so the caller says it.
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
export function useWithNew<V, T extends { id: string }>(
  query: { data: T[] | undefined; error: Error | null; isPending: boolean; isFetching: boolean },
  kind: string,
  /** Draws one up from what was sent, or `null` if it isn't for this list. */
  make: (input: V, id: string, at: string) => T | null,
  /** For a list that is newest first: the date or time an item goes by. On top without it. */
  when?: (item: T) => string,
) {
  const { data, error, isPending, isFetching } = query;
  const added = useNew<V>(kind).flatMap(({ id, input, at, sent }) => {
    if (!data || data.some((x) => x.id === sent?.id)) return [];
    return make(input, id, at) ?? [];
  });
  if (!data || added.length === 0) return { data, error, isPending, isFetching };
  const all = [...data];
  for (const item of added.toReversed()) {
    const at = when ? all.findIndex((x) => when(x) <= when(item)) : 0;
    all.splice(at < 0 ? all.length : at, 0, item);
  }
  return { data: all, error, isPending, isFetching };
}

/**
 * Props that mark a row as not saved yet: global.css draws the symbol. A new thing can't be
 * opened until it has a real id.
 */
export function useUnsaved() {
  const editing = useMutationState({
    filters: { mutationKey: ['save'], status: 'pending' },
    select: (m: Mutation) =>
      m.options.mutationKey?.[2] === 'edit' ? (m.state.variables as { id: string }).id : null,
  });
  return (id: string) => {
    if (isNew(id)) return { 'data-unsaved': true, inert: true };
    return editing.includes(id) ? { 'data-unsaved': true } : {};
  };
}

/** Everything that isn't saved, for the tray. */
export function useUnsavedList() {
  return useMutationState({
    filters: { mutationKey: ['save'], predicate: unsettled },
    select: (mutation: Mutation) => ({
      mutation,
      name: (mutation.meta?.['name'] as (v: unknown) => string)(mutation.state.variables),
      error: mutation.state.status === 'error' ? mutation.state.error : null,
    }),
  });
}
