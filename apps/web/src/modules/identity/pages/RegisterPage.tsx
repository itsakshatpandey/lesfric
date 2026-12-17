import { useState, type SyntheticEvent } from 'react';
import { Link } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Select, TextField } from '../../../shared/ui/Field';
import { AuthLayout } from '../components/AuthLayout';
import s from '../components/auth.module.css';
import { useAuth } from '../hooks/auth-context';

const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const zones = [...new Set([browserZone, 'UTC', ...Intl.supportedValuesOf('timeZone')])];

export function RegisterPage() {
  const { register } = useAuth();
  const [form, setForm] = useState({
    displayName: '',
    email: '',
    password: '',
    timezone: browserZone,
  });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
  };

  async function submit(e: SyntheticEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await register(form);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Create an account">
      <form className={s.fields} onSubmit={submit}>
        <TextField
          label="Name"
          required
          autoFocus
          maxLength={80}
          value={form.displayName}
          onChange={set('displayName')}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="username"
          required
          value={form.email}
          onChange={set('email')}
        />
        <TextField
          label="Password, 10 characters or more"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={128}
          value={form.password}
          onChange={set('password')}
        />
        <Select
          label="Timezone"
          value={form.timezone}
          onChange={(timezone) => {
            setForm((f) => ({ ...f, timezone }));
          }}
          options={zones.map((z) => ({ value: z, label: z }))}
        />
        <ErrorNote error={error} />
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? 'Creating…' : 'Create account'}
        </Button>
      </form>
      <p className={s.alt}>
        Already have one? <Link to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
