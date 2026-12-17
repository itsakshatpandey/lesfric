import { howGoalsFeel, signed } from '../domain/insights';
import { useYear } from '../hooks/queries';
import s from './goal-feeling.module.css';

/** How days spent on a top-level goal have felt. Nothing until there's enough to say. */
export function GoalFeeling({ goalId }: { goalId: string }) {
  const year = useYear();
  if (!year.data) return null;
  const feel = howGoalsFeel(year.data.days, year.data.names).find((g) => g.id === goalId);
  if (!feel) return null;
  return (
    <section className={`${s.card ?? ''} rise`} aria-label="How this goal feels">
      <h3>How this goal feels</h3>
      <b className="mono">{signed(feel.average)}</b>
      <p>
        On the {feel.days} days you gave it time and logged a feeling, on a scale of −2 to +2. Your
        days overall average {signed(feel.overall)}.
      </p>
    </section>
  );
}
