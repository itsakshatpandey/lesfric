import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { ago, plural } from '../domain/format';
import { useReachState, useWrite } from '../hooks/queries';
import s from '../reach.module.css';
import { Link } from 'react-router';

export function StatusLine() {
  const state = useReachState();
  const check = useWrite((api) => api.check());
  const data = state.data;
  if (!data) return <ErrorNote error={state.error} />;
  const checking = data.checking || check.isPending;
  const { ai } = data;
  return (
    <div className={s.stack}>
      <div className={s.status}>
        <span>
          {checking
            ? 'Checking now. This can take 3 minutes.'
            : data.lastCheckAt
              ? `Checked ${ago(data.lastCheckAt)}`
              : 'Not checked yet'}
        </span>
        {data.lastSummary && <span>{plural(data.lastSummary.added, 'new job')}</span>}
        {data.firstLook && (
          <span>
            First look: {data.firstLook.read} of {data.firstLook.total} companies read
          </span>
        )}
        {data.failing > 0 && (
          <Link className={s.link} to="/reach/companies?show=failing">
            {plural(data.failing, 'company', 'companies')} failing
          </Link>
        )}
        {data.notes.map((note) => (
          <span key={note}>{note}</span>
        ))}
        {!ai.enabled && <span>AI is off</span>}
        {ai.pausedUntil && <span>AI paused for a while, Claude asked to slow down</span>}
        {ai.error && <span className={s.warn}>{ai.error}</span>}
        {!data.profileReady && (
          <Link className={s.link} to="/reach/resume">
            Add your resume
          </Link>
        )}
        <Button
          variant="ghost"
          disabled={checking}
          onClick={() => {
            check.mutate(undefined);
          }}
        >
          {checking ? 'Checking…' : 'Check now'}
        </Button>
      </div>
      <ErrorNote error={check.error} />
    </div>
  );
}
