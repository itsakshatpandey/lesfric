import { Pencil, Star } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Select } from '../../../shared/ui/Field';
import { LoadMore } from '../../../shared/ui/LoadMore';
import { SearchBox } from '../../../shared/ui/SearchBox';
import type { ReachCompany, ReachCompanyPatch } from '../api/reach-api';
import { CompanyDialog } from '../components/CompanyDialog';
import { ago, plural } from '../domain/format';
import { applied } from '../domain/track';
import { useCompanies, useJobs, useWrite } from '../hooks/queries';
import s from '../reach.module.css';

const PAGE = 40;
const GROUPS = ['product', 'quant', 'startup', 'services', 'other'];
const SHOW = [
  { value: '', label: 'All' },
  { value: 'on', label: 'Switched on' },
  { value: 'off', label: 'Switched off' },
  { value: 'failing', label: 'Failing' },
  { value: 'open', label: 'With open roles' },
  { value: 'manual', label: 'Check these yourself' },
];

const pay = (c: ReachCompany) =>
  c.payLakh === null
    ? 'Pay not known'
    : c.payBasis === 'likely'
      ? `Probably above ₹${String(c.payLakh)} L (our guess)`
      : `₹${String(c.payLakh)} L, ${c.payNote ?? 'reported'}`;

export function CompaniesPage() {
  const companies = useCompanies();
  const jobs = useJobs();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [editing, setEditing] = useState<ReachCompany | 'new' | null>(null);
  const edit = useWrite((api, v: { id: string; patch: ReachCompanyPatch }) =>
    api.patchCompany(v.id, v.patch),
  );
  const many = useWrite(async (api, v: { ids: string[]; enabled: boolean }) => {
    for (const id of v.ids) await api.patchCompany(id, { enabled: v.enabled });
  });
  const starters = useWrite((api) => api.addStarters());
  const more = useCallback(() => {
    setShown((n) => n + PAGE);
  }, []);
  if (!companies.data) {
    return companies.error ? (
      <ErrorNote error={companies.error} />
    ) : (
      <p className={s.quiet}>Loading…</p>
    );
  }
  const show = params.get('show') ?? '';
  const open = new Map<string, number>();
  for (const job of jobs.data ?? []) {
    if (job.companyId && !job.closedAt && job.verdict !== 'out') {
      open.set(job.companyId, (open.get(job.companyId) ?? 0) + 1);
    }
  }
  const sent = new Map<string, number>();
  for (const job of applied(jobs.data ?? [])) {
    if (job.companyId) sent.set(job.companyId, (sent.get(job.companyId) ?? 0) + 1);
  }
  const manual = (c: ReachCompany) => c.source.kind === 'manual';
  const list = companies.data
    .filter(
      (c) =>
        (!q || c.name.toLowerCase().includes(q.toLowerCase())) &&
        (!group || c.group === group) &&
        (show === 'on'
          ? c.enabled
          : show === 'off'
            ? !c.enabled
            : show === 'failing'
              ? !!c.lastError && c.enabled
              : show === 'open'
                ? open.has(c.id)
                : show === 'manual'
                  ? manual(c)
                  : true),
    )
    .sort((a, b) => Number(b.favourite) - Number(a.favourite) || a.name.localeCompare(b.name));
  return (
    <>
      <div className={s.filters}>
        <SearchBox
          label="Search companies"
          value={q}
          onChange={(v) => {
            setQ(v);
            setShown(PAGE);
          }}
        />
        <Select
          label="Group"
          value={group}
          options={[
            { value: '', label: 'All groups' },
            ...GROUPS.map((g) => ({ value: g, label: g })),
          ]}
          onChange={setGroup}
        />
        <Select
          label="Show"
          value={show}
          options={SHOW}
          onChange={(v) => {
            setParams(v ? { show: v } : {}, { replace: true });
          }}
        />
      </div>
      <div className={s.row}>
        <span className={s.quiet}>{plural(list.length, 'company', 'companies')}</span>
        <span className={s.grow} />
        {group && (
          <>
            {[true, false].map((enabled) => (
              <Button
                key={String(enabled)}
                disabled={many.isPending}
                onClick={() => {
                  const ids = companies.data
                    .filter((c) => c.group === group && c.enabled !== enabled)
                    .map((c) => c.id);
                  many.mutate({ ids, enabled });
                }}
              >
                Switch {enabled ? 'on' : 'off'} all {group}
              </Button>
            ))}
          </>
        )}
        <Button
          variant="ghost"
          disabled={starters.isPending}
          onClick={() => {
            starters.mutate(undefined);
          }}
        >
          {starters.data ? `Added ${String(starters.data.added)}` : 'Add missing starters'}
        </Button>
        <Button
          variant="primary"
          onClick={() => {
            setEditing('new');
          }}
        >
          Add company
        </Button>
      </div>
      <ErrorNote error={edit.error ?? many.error ?? starters.error} />
      <ul className={s.list}>
        {list.slice(0, shown).map((c) => (
          <li key={c.id} className={s.card}>
            <div className={s.row}>
              <label className={`${s.check ?? ''} ${s.grow ?? ''}`}>
                <input
                  type="checkbox"
                  role="switch"
                  checked={c.enabled}
                  onChange={(e) => {
                    edit.mutate({ id: c.id, patch: { enabled: e.target.checked } });
                  }}
                />
                <b>{c.name}</b>
              </label>
              <Button
                icon
                variant="ghost"
                aria-pressed={c.favourite}
                aria-label={c.favourite ? `Unfavourite ${c.name}` : `Favourite ${c.name}`}
                onClick={() => {
                  edit.mutate({ id: c.id, patch: { favourite: !c.favourite } });
                }}
              >
                <Star size={16} fill={c.favourite ? 'currentColor' : 'none'} />
              </Button>
              <Button
                icon
                variant="ghost"
                aria-label={`Edit ${c.name}`}
                onClick={() => {
                  setEditing(c);
                }}
              >
                <Pencil size={15} />
              </Button>
            </div>
            <span className={s.quiet}>
              {pay(c)}
              {manual(c)
                ? ' · check it yourself'
                : c.lastCheckedAt
                  ? ` · checked ${ago(c.lastCheckedAt)}`
                  : ' · not checked yet'}
              {open.has(c.id) && ` · ${plural(open.get(c.id) ?? 0, 'open role')}`}
              {sent.has(c.id) && ` · applied to ${String(sent.get(c.id))}`}
            </span>
            {c.careersUrl && (
              <a className={s.link} href={c.careersUrl} target="_blank" rel="noreferrer">
                Careers page
              </a>
            )}
            {c.lastError && c.enabled && <span className={s.warn}>{c.lastError}</span>}
          </li>
        ))}
      </ul>
      {shown < list.length && <LoadMore onMore={more} />}
      {editing && (
        <CompanyDialog
          company={editing === 'new' ? null : editing}
          onClose={() => {
            setEditing(null);
          }}
        />
      )}
    </>
  );
}
