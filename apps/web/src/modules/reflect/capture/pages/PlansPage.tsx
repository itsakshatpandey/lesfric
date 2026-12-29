import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { addDays, shortDate, todayIn } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { LoadMore } from '../../../../shared/ui/LoadMore';
import { DayTextDialog } from '../components/DayTextDialog';
import { useCaptureDeps } from '../hooks/capture-context';
import { useDeletePlan, usePlanPages, useSavedPlan, useWritePlan } from '../hooks/queries';
import s from './capture-page.module.css';

export function PlansPage() {
  const { timezone } = useCaptureDeps();
  const plans = usePlanPages();
  const write = useWritePlan();
  const remove = useDeletePlan();
  const [writing, setWriting] = useState<string | null>(null);
  const today = todayIn(timezone);
  const label = (date: string) =>
    date === today ? 'Today' : date === addDays(today, 1) ? 'Tomorrow' : shortDate(date, today);

  return (
    <>
      <div className={`${s.head ?? ''} rise`}>
        <h1 className={s.title}>Plans</h1>
        <Button
          variant="primary"
          disabled={!plans.data}
          onClick={() => {
            setWriting(today);
          }}
        >
          <Plus size={17} />
          Plan
        </Button>
      </div>
      <ErrorNote error={plans.error} />
      {plans.data?.map((plan) => (
        <article key={plan.id} className={`${s.panel ?? ''} rise`}>
          <header>
            <h3>{label(plan.date)}</h3>
            <Button
              icon
              variant="ghost"
              aria-label={`Edit ${plan.date}`}
              onClick={() => {
                setWriting(plan.date);
              }}
            >
              <Pencil size={16} />
            </Button>
          </header>
          <p className={s.text}>{plan.text}</p>
        </article>
      ))}
      {plans.hasMore && <LoadMore onMore={plans.more} busy={plans.busy} />}
      {plans.data?.length === 0 && (
        <p className={`${s.panel ?? ''} ${s.muted ?? ''} rise`}>
          Write down how you want a day to go. You can plan today, or any day ahead.
        </p>
      )}
      {writing && plans.data && (
        <DayTextDialog
          title="Plan for the day"
          label="Plan"
          placeholder="What do you want this day to look like?"
          allowFuture
          useSaved={useSavedPlan}
          date={writing}
          onSave={(date, text) => write.mutateAsync({ date, text })}
          onDelete={(date) => remove.mutateAsync(date)}
          onClose={() => {
            setWriting(null);
          }}
        />
      )}
    </>
  );
}
