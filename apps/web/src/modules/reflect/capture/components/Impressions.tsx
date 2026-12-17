import { Heart, MessageSquare } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import type { Feeling, Thought } from '../api/capture-api';
import { toneLabel } from '../domain/feelings';
import { useCaptureDeps } from '../hooks/capture-context';
import { useFeelings, useFeelingTypes, useThoughts } from '../hooks/queries';
import { FeelingDialog } from './FeelingDialog';
import { ThoughtDialog } from './ThoughtDialog';
import s from './impressions.module.css';

type Impression =
  | { kind: 'thought'; at: string; thought: Thought }
  | { kind: 'feeling'; at: string; feeling: Feeling };

type Editing = { kind: 'thought'; thought?: Thought } | { kind: 'feeling'; feeling?: Feeling };

/** Thoughts and feelings about one person, newest first, with buttons to add more. */
export function Impressions({ personId, name }: { personId: string; name: string }) {
  const { timezone } = useCaptureDeps();
  const feelings = useFeelings(personId);
  const thoughts = useThoughts(personId);
  const types = useFeelingTypes();
  const [editing, setEditing] = useState<Editing | null>(null);
  const today = todayIn(timezone);
  const close = () => {
    setEditing(null);
  };

  const items: Impression[] = [
    ...(thoughts.data ?? []).map((t) => ({ kind: 'thought' as const, at: t.at, thought: t })),
    ...(feelings.data ?? []).map((f) => ({ kind: 'feeling' as const, at: f.at, feeling: f })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const when = (iso: string) => {
    const day = zonedParts(new Date(iso), timezone).date;
    return day === today ? 'Today' : shortDate(day, today);
  };

  return (
    <section className={`${s.panel ?? ''} rise`}>
      <header>
        <h3>Impressions</h3>
        <div className={s.buttons}>
          <Button
            onClick={() => {
              setEditing({ kind: 'thought' });
            }}
          >
            <MessageSquare size={15} />
            Thought
          </Button>
          <Button
            onClick={() => {
              setEditing({ kind: 'feeling' });
            }}
          >
            <Heart size={15} />
            Feeling
          </Button>
        </div>
      </header>
      <ErrorNote error={feelings.error ?? thoughts.error ?? types.error} />
      {items.length === 0 ? (
        <p className={s.muted}>Thoughts and feelings about {name} will show up here.</p>
      ) : (
        <ul className={s.impressions}>
          {items.map((item) => {
            const type =
              item.kind === 'feeling'
                ? types.data?.find((t) => t.id === item.feeling.feelingTypeId)
                : null;
            const text = item.kind === 'thought' ? item.thought.text : item.feeling.note;
            return (
              <li key={item.kind === 'thought' ? item.thought.id : item.feeling.id}>
                <button
                  type="button"
                  className={s.impression}
                  data-testid="impression"
                  onClick={() => {
                    setEditing(
                      item.kind === 'thought'
                        ? { kind: 'thought', thought: item.thought }
                        : { kind: 'feeling', feeling: item.feeling },
                    );
                  }}
                >
                  <small>
                    {type && <i style={{ '--color': type.color } as CSSProperties} />}
                    <b>{type ? type.name : 'Thought'}</b>
                    {when(item.at)}
                  </small>
                  {text && <p>{text}</p>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {editing?.kind === 'thought' && (
        <ThoughtDialog
          {...(editing.thought && { thought: editing.thought })}
          personIds={[personId]}
          onClose={close}
        />
      )}
      {editing?.kind === 'feeling' && (
        <FeelingDialog
          {...(editing.feeling && { feeling: editing.feeling })}
          personIds={[personId]}
          onClose={close}
        />
      )}
    </section>
  );
}

/** How the feelings logged about a person average out, in words. */
export function UsualFeeling({ personId }: { personId: string }) {
  const feelings = useFeelings(personId);
  const types = useFeelingTypes();
  const tones = (feelings.data ?? []).flatMap(
    (f) => types.data?.find((t) => t.id === f.feelingTypeId)?.tone ?? [],
  );
  if (tones.length === 0) return <>No feelings yet</>;
  return <>{toneLabel(tones.reduce((a, b) => a + b, 0) / tones.length)}</>;
}
