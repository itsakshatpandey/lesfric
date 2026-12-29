import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Plan, PlanRequest, TargetRequest, WeekReview, WeekTarget } from '@lesfric/contracts';
import { useInstant, useSaver, useWithNew } from '../../../../shared/lib/saving';
import type { InsightsApi } from '../api/insights-api';
import { useInsightsDeps } from './insights-context';

export function useWeekReview(date: string) {
  const { api } = useInsightsDeps();
  return useQuery({ queryKey: ['insights', 'review', date], queryFn: () => api.week(date) });
}

export function usePlans() {
  const { api } = useInsightsDeps();
  const query = useQuery({ queryKey: ['insights', 'plans'], queryFn: () => api.plans() });
  return useWithNew<PlanRequest, Plan>(query, 'reminder', (input, id) => ({ ...input, id }));
}

export function useChoices() {
  const { api } = useInsightsDeps();
  return useQuery({ queryKey: ['insights', 'choices'], queryFn: () => api.choices() });
}

/** Any change, after which everything on screen is read again. */
export function useChange<V>(work: (api: InsightsApi, value: V) => Promise<unknown>) {
  const { api } = useInsightsDeps();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (value: V) => work(api, value),
    onSuccess: () => client.invalidateQueries(),
  });
}

export function useReminderSaver() {
  const { api } = useInsightsDeps();
  return useSaver<PlanRequest, PlanRequest, unknown>({
    kind: 'reminder',
    label: 'Reminder',
    nameOf: (v) => v.label,
    create: (input) => api.savePlan(input),
    update: (id, input) => api.savePlan(input, id),
    remove: (id) => api.deletePlan(id),
  });
}

/** `change` applied to the review of one week, wherever it is on screen. */
const inWeek =
  (week: string, change: (review: WeekReview) => Partial<WeekReview>) =>
  (item: Record<string, unknown>) =>
    item['week'] === week && Array.isArray(item['targets'])
      ? { ...item, ...change(item as unknown as WeekReview) }
      : item;

/** A pick the week doesn't have yet, as far as it can be told before the server works it out. */
function draftTarget(review: WeekReview, id: string, request: TargetRequest): WeekTarget {
  const { kind, minutes, lines, main } = request;
  const choice = (kind === 'category' ? review.categories : review.goals).find((c) => c.id === id);
  const person = review.people.find((p) => p.id === id);
  const spent = choice ?? {
    trackedMinutes: person?.minutes ?? 0,
    focusedMinutes: person?.minutes ?? 0,
  };
  return {
    kind,
    id,
    name: choice?.name ?? person?.name ?? 'Time with people',
    minutes: minutes ?? 0,
    firstMinutes: minutes ?? 0,
    lines: lines?.map((l) => ({ ...l, done: l.done ?? false })) ?? [],
    main: main ?? false,
    dropped: false,
    trackedMinutes: spent.trackedMinutes,
    focusedMinutes: spent.focusedMinutes,
    shortWeeks: 0,
    changes: [],
  };
}

/** Sets a target. */
export function useSetTarget(week: string) {
  const { api } = useInsightsDeps();
  return useInstant(
    'Setting a target',
    (v: { id: string; target: TargetRequest }) => api.setTarget(v.id, week, v.target),
    ({ id, target }) =>
      inWeek(week, (review) => {
        const { minutes, lines, main } = target;
        const targets = review.targets.map((t) => {
          // There is one main pick at most.
          if (t.id !== id) return main ? { ...t, main: false } : t;
          return {
            ...t,
            dropped: false,
            minutes: minutes ?? t.minutes,
            lines: lines?.map((l) => ({ ...l, done: l.done ?? false })) ?? t.lines,
            main: main ?? t.main,
          };
        });
        if (targets.some((t) => t.id === id)) return { targets };
        return {
          targets: [...targets, draftTarget(review, id, target)],
          previous: review.previous.filter((p) => p.id !== id),
        };
      }),
  );
}

export function useDropTarget(week: string) {
  const { api } = useInsightsDeps();
  return useInstant(
    'Dropping a target',
    (id: string) => api.removeTarget(id, week),
    (id) =>
      inWeek(week, ({ targets }) => ({
        targets: targets.map((t) => (t.id === id ? { ...t, dropped: true } : t)),
      })),
  );
}

export function useDismissOffer(week: string) {
  const { api } = useInsightsDeps();
  return useInstant(
    'Ignoring an offer',
    (id: string) => api.dismissOffer(id, week),
    (id) => inWeek(week, ({ offers }) => ({ offers: offers.filter((o) => o.id !== id) })),
  );
}
