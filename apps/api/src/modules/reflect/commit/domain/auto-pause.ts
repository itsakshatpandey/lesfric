import type { Goal } from './types.js';

export interface EffectiveAutoPause {
  enabled: boolean;
  afterDays: number | null;
  inheritedFrom: { id: string; name: string } | null;
}

type Setting = Pick<Goal, 'id' | 'name' | 'autoPauseMode' | 'autoPauseAfterDays'>;

const DISABLED: EffectiveAutoPause = { enabled: false, afterDays: null, inheritedFrom: null };

function own(goal: Setting): EffectiveAutoPause {
  return goal.autoPauseMode === 'on'
    ? { enabled: true, afterDays: goal.autoPauseAfterDays, inheritedFrom: null }
    : DISABLED;
}

/** The effective setting of a child, given the already resolved setting of its parent. */
export function inheritAutoPause(
  goal: Setting,
  parent: (Setting & { effective: EffectiveAutoPause }) | null,
): EffectiveAutoPause {
  if (goal.autoPauseMode !== 'inherit') return own(goal);
  if (!parent) return DISABLED;
  const source =
    parent.effective.inheritedFrom ??
    (parent.autoPauseMode === 'inherit' ? null : { id: parent.id, name: parent.name });
  return { ...parent.effective, inheritedFrom: source };
}

export function effectiveAutoPause(
  goal: Setting,
  ancestorsNearestFirst: readonly Setting[],
): EffectiveAutoPause {
  if (goal.autoPauseMode !== 'inherit') return own(goal);
  const source = ancestorsNearestFirst.find((a) => a.autoPauseMode !== 'inherit');
  if (!source) return DISABLED;
  return { ...own(source), inheritedFrom: { id: source.id, name: source.name } };
}

/** Resolves the setting for every goal of one user in a single pass. */
export function resolveAllAutoPause(goals: readonly Goal[]): Map<string, EffectiveAutoPause> {
  const byId = new Map(goals.map((g) => [g.id, g]));
  const out = new Map<string, EffectiveAutoPause>();
  const resolve = (goal: Goal): EffectiveAutoPause => {
    const known = out.get(goal.id);
    if (known) return known;
    const parent = goal.parentGoalId ? byId.get(goal.parentGoalId) : undefined;
    const value = inheritAutoPause(goal, parent ? { ...parent, effective: resolve(parent) } : null);
    out.set(goal.id, value);
    return value;
  };
  for (const g of goals) resolve(g);
  return out;
}

export function isDueForPause(
  goal: Pick<Goal, 'status' | 'lastActivityAt'>,
  effective: EffectiveAutoPause,
  now: Date,
): boolean {
  return (
    goal.status === 'active' &&
    effective.enabled &&
    effective.afterDays != null &&
    now.getTime() - goal.lastActivityAt.getTime() > effective.afterDays * 86_400_000
  );
}
