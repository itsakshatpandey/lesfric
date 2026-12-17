import { Plus, Search } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router';
import { todayIn } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Select } from '../../../../shared/ui/Field';
import type { Person } from '../api/connect-api';
import { Avatar } from '../components/Avatar';
import { PersonDialog } from '../components/PersonDialog';
import { daysAgo, duration } from '../domain/format';
import { useConnectDeps } from '../hooks/connect-context';
import { usePeople } from '../hooks/queries';
import s from './connect-pages.module.css';

type Sort = 'recent' | 'time' | 'longest' | 'name';

const sorts: { value: Sort; label: string }[] = [
  { value: 'recent', label: 'Recently seen' },
  { value: 'time', label: 'Most time' },
  { value: 'longest', label: 'Longest since' },
  { value: 'name', label: 'Name' },
];

const compare: Record<Sort, (a: Person, b: Person) => number> = {
  recent: (a, b) => (b.lastSeen ?? '').localeCompare(a.lastSeen ?? ''),
  time: (a, b) => b.totalMinutes - a.totalMinutes,
  longest: (a, b) => (a.lastSeen ?? '9999').localeCompare(b.lastSeen ?? '9999'),
  name: (a, b) => a.name.localeCompare(b.name),
};

export function PeoplePage() {
  const { timezone } = useConnectDeps();
  const navigate = useNavigate();
  const people = usePeople();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [sort, setSort] = useState<Sort>('recent');
  const [adding, setAdding] = useState(false);

  const today = todayIn(timezone);
  const all = people.data ?? [];
  // Groups are free text, so "Friend" and "friend" are offered once.
  const groups = [
    ...new Map(all.flatMap((p) => (p.group ? [[p.group.toLowerCase(), p.group]] : []))).entries(),
  ].sort(([a], [b]) => a.localeCompare(b));
  const needle = query.trim().toLowerCase();
  const shown = all
    .filter(
      (p) =>
        (!group || p.group?.toLowerCase() === group) &&
        (!needle ||
          [p.name, p.group, p.from, p.metAt].some((v) => v?.toLowerCase().includes(needle))),
    )
    .sort(compare[sort]);

  return (
    <>
      <h1 className={`${s.title ?? ''} rise`}>People</h1>
      <ErrorNote error={people.error} />
      <div className={s.toolbar}>
        <label className={s.search}>
          <Search size={17} />
          <input
            value={query}
            placeholder="Search people"
            aria-label="Search people"
            onChange={(e) => {
              setQuery(e.target.value);
            }}
          />
        </label>
        {groups.length > 0 && (
          <div className={s.filter}>
            <Select
              label="Group"
              value={group}
              onChange={setGroup}
              options={[
                { value: '', label: 'All groups' },
                ...groups.map(([value, label]) => ({ value, label })),
              ]}
            />
          </div>
        )}
        <div className={s.filter}>
          <Select label="Sort" value={sort} onChange={setSort} options={sorts} />
        </div>
        <div className={s.end}>
          <Button
            variant="primary"
            onClick={() => {
              setAdding(true);
            }}
          >
            <Plus size={17} />
            Person
          </Button>
        </div>
      </div>

      {people.data && shown.length === 0 && (
        <p className={s.empty}>
          {all.length === 0 ? 'Nobody here yet. Add the first person you know.' : 'No one matches.'}
        </p>
      )}
      <ul className={s.people}>
        {shown.map((p, i) => (
          <li key={p.id} className="rise" style={{ '--i': Math.min(i, 10) } as CSSProperties}>
            <Link to={`/connect/people/${p.id}`} className={s.card} data-testid="person-card">
              <span className={s.who}>
                <Avatar name={p.name} size={46} />
                <span>
                  <b>{p.name}</b>
                  <small>{[p.group, p.from].filter(Boolean).join(' · ') || ' '}</small>
                </span>
              </span>
              <span className={s.seen}>
                <span>
                  {p.lastSeen ? `Seen ${daysAgo(p.lastSeen, today)}` : 'No interactions yet'}
                </span>
                {p.recentMinutes > 0 && (
                  <span className="mono">{duration(p.recentMinutes * 60_000)} this month</span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {adding && (
        <PersonDialog
          onClose={() => {
            setAdding(false);
          }}
          onSaved={(person) => {
            void navigate(`/connect/people/${person.id}`);
          }}
        />
      )}
    </>
  );
}
