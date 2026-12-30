import { SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { Select } from '../../../shared/ui/Field';
import { Pills } from '../../../shared/ui/Pills';
import { SearchBox } from '../../../shared/ui/SearchBox';
import { CITIES, ROLES, SOURCES, WHERE, type Filters, type Where } from '../domain/filters';
import s from '../reach.module.css';

const any = (label: string) => ({ value: '', label });
const options = (values: readonly string[], first: string) => [
  any(first),
  ...values.map((v) => ({ value: v, label: v })),
];

const GROUPS = [
  any('Any company'),
  { value: 'product', label: 'Product' },
  { value: 'quant', label: 'Quant' },
  { value: 'startup', label: 'Startup' },
  { value: 'services', label: 'Services' },
  { value: 'other', label: 'Other' },
];

export function FilterBar({
  filters,
  counts,
  skills,
  set,
}: {
  filters: Filters;
  counts: Partial<Record<Where, number>>;
  skills: string[];
  set: (name: string, value: string) => void;
}) {
  // The URL lags behind the keys, so while the box has focus it shows what was typed.
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const known = filters.hideUnknownPay;
  const toggle = (name: string, label: string, on: boolean) => (
    <label className={s.check}>
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => {
          set(name, e.target.checked ? '1' : '');
        }}
      />
      {label}
    </label>
  );
  const select = (
    name: string,
    label: string,
    value: string,
    list: { value: string; label: string }[],
  ) => (
    <Select
      label={label}
      value={value}
      options={list}
      onChange={(v) => {
        set(name, v);
      }}
    />
  );
  // How many of the filters out of sight are in use.
  const hidden = [
    filters.role,
    filters.city,
    filters.group,
    filters.source,
    filters.pay !== null,
    filters.fit,
    filters.missing,
    filters.skill,
    filters.freshers,
    known,
    filters.out,
  ].filter(Boolean).length;
  return (
    <>
      <div className={s.tabs}>
        <Pills
          label="Which jobs"
          options={WHERE}
          value={filters.where}
          counts={counts}
          onChange={(v) => {
            set('where', v === 'For you' ? '' : v);
          }}
        />
      </div>
      <div className={s.filters}>
        <SearchBox
          label="Search title, company or place"
          value={typed ?? filters.q}
          onChange={(v) => {
            setTyped(v);
            set('q', v);
          }}
          onBlur={() => {
            setTyped(null);
          }}
        />
        {select('posted', 'Posted', filters.posted, [
          any('Any time'),
          { value: '1', label: 'Last 24 hours' },
          { value: '3', label: 'Last 3 days' },
          { value: '7', label: 'Past week' },
          { value: '14', label: 'Past 2 weeks' },
        ])}
        {select('exp', 'Experience', filters.exp, [
          any('Any experience'),
          { value: '0', label: 'Freshers (0 years)' },
          { value: '1', label: 'Up to 1 year' },
          { value: '2', label: 'Up to 2 years' },
          { value: '3', label: 'Up to 3 years' },
          { value: 'none', label: 'Not stated' },
        ])}
        {select('sort', 'Order', filters.sort, [
          { value: '', label: 'Newest first' },
          { value: 'best', label: 'Best match first' },
        ])}
        <Button
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
          }}
        >
          <SlidersHorizontal size={15} /> {open ? 'Fewer filters' : 'More filters'}
          {hidden > 0 && ` (${String(hidden)})`}
        </Button>
      </div>
      {open && (
        <div className={s.card}>
          <div className={s.more}>
            {select('role', 'Role', filters.role, options(ROLES, 'Any role'))}
            {select(
              'city',
              'City',
              filters.city,
              options(
                CITIES.map(([n]) => n),
                'Any city',
              ),
            )}
            {select('group', 'Company', filters.group, GROUPS)}
            {select('source', 'Source', filters.source, [
              any('Any source'),
              ...Object.entries(SOURCES).map(([value, label]) => ({ value, label })),
            ])}
            {select('pay', 'Pays at least', filters.pay === null ? '' : String(filters.pay), [
              any('Any pay'),
              ...[10, 20, 30, 40, 60].map((n) => ({
                value: String(n),
                label: `₹${String(n)} L`,
              })),
            ])}
            {select('fit', 'Compared', filters.fit, [
              any('Any result'),
              { value: 'strong', label: 'Strong match' },
              { value: 'good', label: 'Good match' },
              { value: 'weak', label: 'Weak match' },
            ])}
            {select('missing', 'Missing skills', filters.missing, [
              any('Any'),
              { value: '2', label: 'At most 2' },
              { value: '1', label: 'At most 1' },
              { value: '0', label: 'None' },
            ])}
            {select('skill', 'Asks for', filters.skill, options(skills, 'Any skill'))}
          </div>
          <div className={s.row}>
            {toggle('fresh', 'Freshers only', filters.freshers)}
            {toggle('known', 'Hide unknown pay', filters.hideUnknownPay)}
            {toggle('out', 'Show ruled out', filters.out)}
          </div>
        </div>
      )}
    </>
  );
}
