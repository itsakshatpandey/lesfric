import { Heart, MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { toneLabel } from '../domain/feelings';
import { useFeelings, useFeelingTypes, useThoughts } from '../hooks/queries';
import { FeelingDialog } from './FeelingDialog';
import { ThoughtDialog } from './ThoughtDialog';
import { Track } from './Track';
import s from './impressions.module.css';

/** Thoughts and feelings about one person, newest first, with buttons to add more. */
export function Impressions({ personId, name }: { personId: string; name: string }) {
  const feelings = useFeelings({ personId });
  const thoughts = useThoughts({ personId });
  const [adding, setAdding] = useState<'thought' | 'feeling' | null>(null);
  const close = () => {
    setAdding(null);
  };

  return (
    <section className={`${s.panel ?? ''} rise`}>
      <header>
        <h3>Impressions</h3>
        <div className={s.buttons}>
          <Button
            onClick={() => {
              setAdding('thought');
            }}
          >
            <MessageSquare size={15} />
            Thought
          </Button>
          <Button
            onClick={() => {
              setAdding('feeling');
            }}
          >
            <Heart size={15} />
            Feeling
          </Button>
        </div>
      </header>
      <ErrorNote error={feelings.error ?? thoughts.error} />
      <div className={s.scroll}>
        <Track
          feelings={feelings.data ?? []}
          thoughts={thoughts.data ?? []}
          empty={`Thoughts and feelings about ${name} will show up here.`}
        />
      </div>
      {adding === 'thought' && <ThoughtDialog personIds={[personId]} onClose={close} />}
      {adding === 'feeling' && <FeelingDialog personIds={[personId]} onClose={close} />}
    </section>
  );
}

/** How the feelings logged about a person average out, in words. */
export function UsualFeeling({ personId }: { personId: string }) {
  const feelings = useFeelings({ personId });
  const types = useFeelingTypes();
  const tones = (feelings.data ?? []).flatMap(
    (f) => types.data?.find((t) => t.id === f.feelingTypeId)?.tone ?? [],
  );
  if (tones.length === 0) return <>No feelings yet</>;
  return <>{toneLabel(tones.reduce((a, b) => a + b, 0) / tones.length)}</>;
}
