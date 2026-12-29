import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../shared/ui/Dialog';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Select, TextField } from '../../../shared/ui/Field';
import type { ReachCompany, ReachCompanyPatch } from '../api/reach-api';
import { useWrite } from '../hooks/queries';
import s from '../reach.module.css';

const GROUPS = ['product', 'quant', 'startup', 'services', 'other'] as const;
const GROUP_OPTIONS = GROUPS.map((g) => ({
  value: g,
  label: g.charAt(0).toUpperCase() + g.slice(1),
}));

export function CompanyDialog({
  company,
  onClose,
}: {
  company: ReachCompany | null;
  onClose: () => void;
}) {
  const [name, setName] = useState(company?.name ?? '');
  const [url, setUrl] = useState(company?.careersUrl ?? '');
  const [group, setGroup] = useState(company?.group ?? 'product');
  const [cadence, setCadence] = useState(company?.cadence ?? 'daily');
  const [pay, setPay] = useState(company?.payBasis === 'yours' ? String(company.payLakh) : '');
  const [said, setSaid] = useState('');
  const add = useWrite((api) => api.addCompany({ name, careersUrl: url, group }));
  const edit = useWrite((api, patch: ReachCompanyPatch) =>
    api.patchCompany(company?.id ?? '', patch),
  );
  const remove = useWrite((api, id: string) => api.deleteCompany(id));
  const submit = (e: SyntheticEvent) => {
    e.preventDefault();
    if (!company) {
      add.mutate(undefined, {
        onSuccess: (done) => {
          setSaid(done.message ?? `Added. It lists ${String(done.roles)} roles.`);
        },
      });
      return;
    }
    const patch: ReachCompanyPatch = {
      name,
      group,
      cadence,
      ...(url && url !== company.careersUrl && { careersUrl: url }),
      ...((pay !== '' || company.payBasis === 'yours') && {
        payLakh: pay === '' ? null : Number(pay),
      }),
    };
    edit.mutate(patch, { onSuccess: onClose });
  };
  return (
    <Dialog title={company ? company.name : 'Add a company'} onClose={onClose}>
      {said ? (
        <div className={s.stack}>
          <p>{said}</p>
          <DialogActions>
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </DialogActions>
        </div>
      ) : (
        <form className={s.stack} onSubmit={submit}>
          <TextField
            label="Name"
            required
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
          <TextField
            label="Careers link"
            type="url"
            required={!company}
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
            }}
          />
          <Select label="Group" value={group} options={GROUP_OPTIONS} onChange={setGroup} />
          {company && (
            <>
              <Select
                label="Check"
                value={cadence}
                options={[
                  { value: 'hourly', label: 'Every hour' },
                  { value: 'daily', label: 'Once a day' },
                ]}
                onChange={setCadence}
              />
              <TextField
                label="Your figure for its fresher pay, in lakh"
                type="number"
                min={0}
                max={1000}
                value={pay}
                onChange={(e) => {
                  setPay(e.target.value);
                }}
              />
            </>
          )}
          <ErrorNote error={add.error ?? edit.error ?? remove.error} />
          <DialogActions>
            {company && (
              <Button
                variant="ghost"
                onClick={() => {
                  if (confirm(`Remove ${company.name}? Its jobs are kept.`)) {
                    remove.mutate(company.id, { onSuccess: onClose });
                  }
                }}
              >
                Remove
              </Button>
            )}
            <Button type="submit" variant="primary" disabled={add.isPending || edit.isPending}>
              {add.isPending ? 'Reading the feed…' : company ? 'Save' : 'Add'}
            </Button>
          </DialogActions>
        </form>
      )}
    </Dialog>
  );
}
