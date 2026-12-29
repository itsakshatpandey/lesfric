import { useState, type SyntheticEvent } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../shared/ui/Dialog';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { TextArea, TextField } from '../../../shared/ui/Field';
import type { ReachJobInput } from '../api/reach-api';
import { useWrite } from '../hooks/queries';
import s from '../reach.module.css';

export function AddJobDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const add = useWrite((api, input: ReachJobInput) => api.addJob(input));
  const [v, setV] = useState({ url: '', title: '', company: '', location: '', description: '' });
  const field = (name: keyof typeof v) => ({
    value: v[name],
    onChange: (e: { target: { value: string } }) => {
      setV({ ...v, [name]: e.target.value });
    },
  });
  const submit = (e: SyntheticEvent) => {
    e.preventDefault();
    const filled = Object.fromEntries(Object.entries(v).filter(([, value]) => value.trim()));
    add.mutate(filled as ReachJobInput, {
      onSuccess: (job) => {
        onClose();
        void navigate(`/reach/jobs/${job.id}`);
      },
    });
  };
  return (
    <Dialog title="Add a job" onClose={onClose}>
      <form className={s.stack} onSubmit={submit}>
        <TextField label="Link to the posting" type="url" required {...field('url')} />
        <p className={s.quiet}>
          Some links can be read by themselves. For others, give the title and company.
        </p>
        <TextField label="Title" {...field('title')} />
        <TextField label="Company" {...field('company')} />
        <TextField label="Place" {...field('location')} />
        <TextArea label="Description (paste it)" {...field('description')} />
        <ErrorNote error={add.error} />
        <DialogActions>
          <Button type="submit" variant="primary" disabled={add.isPending}>
            {add.isPending ? 'Adding…' : 'Add'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
