import type { Offer } from '@lesfric/contracts';
import { useState } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { hoursText } from '../domain/format';
import { clockOfMinute } from '../domain/review';
import { useChange, useDismissOffer } from '../hooks/review';
import { PlanDialog } from './Plans';
import s from './review.module.css';

/** Something that has fallen behind, with a one-tap reminder for tomorrow. */
function OfferRow({ offer, week }: { offer: Offer; week: string }) {
  const [other, setOther] = useState(false);
  const tomorrow = new Date(`${offer.date}T00:00:00Z`).getUTCDay() || 7;
  const person = offer.kind === 'person';
  const label = person ? `Make time for ${offer.name}` : `Work on ${offer.name}`;
  const remind = useChange((api, minute: number) =>
    api.savePlan({
      label,
      taskId: offer.taskId,
      goalId: offer.kind === 'goal' ? offer.id : null,
      trigger: 'time',
      minute,
      days: [tomorrow],
      afterCategoryId: null,
      active: true,
      until: offer.date,
    }),
  );
  const dismiss = useDismissOffer(week);
  const usual = offer.usualMinute;
  return (
    <li className={s.offer}>
      <span>
        <b>
          {person
            ? `You haven’t seen ${offer.name} yet`
            : `${offer.name} is at ${hoursText(offer.focusedMinutes)} of ${hoursText(offer.targetMinutes)}`}
        </b>
        {usual !== null && ` · you usually start around ${clockOfMinute(usual)}`}
      </span>
      <span className={s.actions}>
        {usual !== null && (
          <Button
            variant="primary"
            disabled={remind.isPending}
            onClick={() => {
              remind.mutate(usual);
            }}
          >
            Remind me tomorrow at {clockOfMinute(usual)}
          </Button>
        )}
        <Button
          onClick={() => {
            setOther(true);
          }}
        >
          Another time
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            dismiss.mutate(offer.id);
          }}
        >
          Ignore
        </Button>
      </span>
      <ErrorNote error={remind.error} />
      {other && (
        <PlanDialog
          about={{
            label,
            goalId: offer.kind === 'goal' ? offer.id : null,
            taskId: offer.taskId,
            days: [tomorrow],
            until: offer.date,
          }}
          onClose={() => {
            setOther(false);
          }}
        />
      )}
    </li>
  );
}

export function Offers({ offers, week }: { offers: Offer[]; week: string }) {
  if (offers.length === 0) return null;
  return (
    <ul className={s.offers}>
      {offers.map((o) => (
        <OfferRow key={o.id} offer={o} week={week} />
      ))}
    </ul>
  );
}
