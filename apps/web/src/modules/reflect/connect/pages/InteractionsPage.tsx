import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { addDays, shortDate, todayIn, zonedInstant } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { DateField } from '../../../../shared/ui/DateField';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Select } from '../../../../shared/ui/Field';
import type { Interaction } from '../api/connect-api';
import { Calendar } from '../components/Calendar';
import { InteractionList } from '../components/InteractionList';
import { OpenInteraction, openingFor, type Opened } from '../components/OpenInteraction';
import { Segmented } from '../components/Segmented';
import { duration, weekStart } from '../domain/format';
import { useConnectDeps } from '../hooks/connect-context';
import { useInteractions, useNow, usePeople, useMediums } from '../hooks/queries';
import s from './connect-pages.module.css';

const views = ['day', 'week', 'list'] as const;
type View = (typeof views)[number];

export function InteractionsPage() {
  const { timezone } = useConnectDeps();
  const now = useNow(30_000);
  const today = todayIn(timezone);
  const [view, setView] = useState<View>('day');
  const [date, setDate] = useState(today);
  const [person, setPerson] = useState('');
  const mediums = useMediums();
  const [medium, setMedium] = useState('');
  const [opened, setOpened] = useState<Opened | null>(null);

  const monday = weekStart(date);
  const dates = view === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(monday, i)) : [date];
  const from = view === 'list' ? addDays(today, -59) : (dates[0] ?? date);
  const to = view === 'list' ? today : (dates.at(-1) ?? date);
  const feed = useInteractions(from, to);
  const people = usePeople();

  const namesOf = (ids: string[]) =>
    ids.flatMap((id) => people.data?.find((p) => p.id === id)?.name ?? []);
  const shown = (feed.data ?? []).filter(
    (i) => (!person || i.personIds.includes(person)) && (!medium || i.medium === medium),
  );

  const windowStart = zonedInstant(from, 0, timezone).getTime();
  const windowEnd = zonedInstant(addDays(to, 1), 0, timezone).getTime();
  const total = shown.reduce((sum, i) => {
    if (!i.start) return sum;
    const start = Math.max(Date.parse(i.start), windowStart);
    const end = Math.min(i.end ? Date.parse(i.end) : now, windowEnd);
    return sum + Math.max(0, end - start);
  }, 0);

  const step = view === 'week' ? 7 : 1;
  const unit = view === 'week' ? 'week' : 'day';
  const atLatest = view === 'week' ? monday >= weekStart(today) : date >= today;
  const open = (item: Interaction) => {
    setOpened(openingFor(item, timezone));
  };

  return (
    <>
      <ErrorNote error={feed.error ?? people.error} />
      <div className={s.toolbar}>
        <Segmented label="View" options={views} value={view} onChange={setView} />
        {view !== 'list' && (
          <div className={s.dates}>
            <Button
              icon
              aria-label={`Previous ${unit}`}
              onClick={() => {
                setDate(addDays(date, -step));
              }}
            >
              <ChevronLeft size={18} />
            </Button>
            {view === 'week' ? (
              <div className={s.week}>
                {shortDate(monday, today)} – {shortDate(addDays(monday, 6), today)}
              </div>
            ) : (
              <div className={s.date}>
                <DateField label="Day" required value={date} onChange={setDate} />
              </div>
            )}
            <Button
              icon
              aria-label={`Next ${unit}`}
              disabled={atLatest}
              onClick={() => {
                const next = addDays(date, step);
                setDate(next > today ? today : next);
              }}
            >
              <ChevronRight size={18} />
            </Button>
          </div>
        )}
        <div className={s.filter}>
          <Select
            label="Person"
            value={person}
            onChange={setPerson}
            options={[
              { value: '', label: 'Everyone' },
              ...(people.data ?? []).map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
        </div>
        <div className={s.filter}>
          <Select
            label="Medium"
            value={medium}
            onChange={setMedium}
            options={[{ value: '', label: 'Any medium' }, ...mediums.options]}
          />
        </div>
        <div className={s.end}>
          {view !== 'list' && (
            <div className={s.total}>
              <b className="mono">{duration(total)}</b>
              <span>with people</span>
            </div>
          )}
          <Button
            variant="primary"
            onClick={() => {
              setOpened({ kind: 'create', date, ...(person && { personIds: [person] }) });
            }}
          >
            <Plus size={17} />
            Interaction
          </Button>
        </div>
      </div>

      {view !== 'list' ? (
        <Calendar
          dates={dates}
          today={today}
          items={shown}
          namesOf={namesOf}
          now={now}
          onOpen={open}
          onCreate={(start, end) => {
            setOpened({ kind: 'create', date, start, end, ...(person && { personIds: [person] }) });
          }}
          onCreateAllDay={(day) => {
            setOpened({
              kind: 'create',
              date: day,
              allDay: true,
              ...(person && { personIds: [person] }),
            });
          }}
        />
      ) : (
        feed.data && (
          <InteractionList
            items={shown}
            namesOf={namesOf}
            today={today}
            now={now}
            empty="No interactions in the last 60 days."
            onOpen={open}
          />
        )
      )}

      {opened && (
        <OpenInteraction
          opened={opened}
          onClose={() => {
            setOpened(null);
          }}
        />
      )}
    </>
  );
}
