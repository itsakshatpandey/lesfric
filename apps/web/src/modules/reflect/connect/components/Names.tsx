import { Link } from 'react-router';
import { Tags } from '../../../../shared/ui/Detail';
import { addDays, shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { nameList } from '../domain/format';
import { useConnectDeps } from '../hooks/connect-context';
import { useInteractions, usePeople } from '../hooks/queries';

/** The people with these ids, each a link to their page. */
export function PersonNames({ ids }: { ids: string[] }) {
  const people = usePeople();
  if (ids.length === 0) return null;
  return (
    <Tags>
      {ids.map((id) => {
        const person = people.data?.find((p) => p.id === id);
        return (
          <li key={id}>
            {person ? <Link to={`/connect/people/${id}`}>{person.name}</Link> : 'Someone'}
          </li>
        );
      })}
    </Tags>
  );
}

/** The interactions with these ids, as "Today · Rahul · Dinner". */
export function InteractionNames({ ids }: { ids: string[] }) {
  const { timezone } = useConnectDeps();
  const today = todayIn(timezone);
  const feed = useInteractions(addDays(today, -365), today);
  const people = usePeople();
  if (ids.length === 0) return null;
  return (
    <Tags>
      {ids.map((id) => {
        const i = feed.data?.find((x) => x.id === id);
        if (!i) return <li key={id}>An earlier interaction</li>;
        const date = i.start ? zonedParts(new Date(i.start), timezone).date : (i.date ?? today);
        const names = i.personIds.flatMap(
          (pid) => people.data?.find((p) => p.id === pid)?.name ?? [],
        );
        return (
          <li key={id}>
            {[
              date === today ? 'Today' : shortDate(date, today),
              nameList(names),
              i.topic ?? i.timeEntry?.label,
            ]
              .filter(Boolean)
              .join(' · ')}
          </li>
        );
      })}
    </Tags>
  );
}
