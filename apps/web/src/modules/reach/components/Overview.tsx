import { RefreshCw } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { dateOf, passes, readFilters } from '../domain/filters';
import { ago, plural } from '../domain/format';
import { useJobs, useReachState, useWrite } from '../hooks/queries';
import s from '../reach.module.css';

const EVERY = readFilters(new URLSearchParams());
const DAY = 86_400_000;

/** What is new, and when Reach last looked. How the looking went is there for who asks. */
export function Overview() {
  const state = useReachState();
  const jobs = useJobs();
  const check = useWrite((api) => api.check());
  const data = state.data;
  if (!data) return <ErrorNote error={state.error} />;
  const checking = data.checking || check.isPending;
  const open = (jobs.data ?? []).filter((j) => passes(j, EVERY, new Map()));
  const since = (days: number) =>
    open.filter((j) => Date.now() - Date.parse(dateOf(j)) < days * DAY).length;
  const [today, week] = [since(1), since(7)];
  const top = open.filter((j) => j.top).length;
  const details = [
    data.lastSummary && `${plural(data.lastSummary.added, 'job')} added by the last check`,
    data.firstLook &&
      `${String(data.firstLook.read)} of ${String(data.firstLook.total)} companies read so far`,
    ...data.notes,
  ].filter((x) => x !== null && x !== '');
  return (
    <section className={s.overview}>
      <div className={s.grow}>
        <h1>
          {!jobs.data
            ? 'Looking at your jobs…'
            : today
              ? `${plural(today, 'new job')} in the last 24 hours`
              : `${plural(week, 'new job')} this week`}
        </h1>
        <p>
          {today > 0 && `${String(week)} this week · `}
          {`${String(open.length)} open for you, ${String(top)} at top companies · `}
          {checking
            ? 'Checking now, this can take a few minutes'
            : data.lastCheckAt
              ? `Checked ${ago(data.lastCheckAt)}`
              : 'Not checked yet'}
        </p>
        {(details.length > 0 || data.failing > 0) && (
          <details>
            <summary>How the last check went</summary>
            <ul>
              {details.map((line) => (
                <li key={line}>{line}</li>
              ))}
              {data.failing > 0 && (
                <li>
                  <Link className={s.link} to="/reach/companies?show=failing">
                    {plural(data.failing, 'company', 'companies')} couldn’t be read
                  </Link>
                </li>
              )}
            </ul>
          </details>
        )}
        <ErrorNote error={check.error} />
      </div>
      <Button
        variant="primary"
        disabled={checking}
        onClick={() => {
          check.mutate(undefined);
        }}
      >
        <RefreshCw size={16} /> {checking ? 'Checking…' : 'Check now'}
      </Button>
    </section>
  );
}
