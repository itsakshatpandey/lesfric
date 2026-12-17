import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../shared/ui/Dialog';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { TextField } from '../../../shared/ui/Field';
import { useAuth, useUser } from '../hooks/auth-context';
import s from './profile.module.css';

const zones = Intl.supportedValuesOf('timeZone');

export function ProfileDialog({ onClose }: { onClose: () => void }) {
  const user = useUser();
  const { updateMe, changePassword } = useAuth();
  const [name, setName] = useState(user.displayName);
  const [timezone, setTimezone] = useState(user.timezone);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [passwordError, setPasswordError] = useState<unknown>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [changed, setChanged] = useState(false);

  async function saveProfile(e: SyntheticEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError(new Error('Your name can’t be empty'));
      return;
    }
    setBusy(true);
    try {
      await updateMe({ displayName: name.trim(), timezone });
      onClose();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  async function savePassword(e: SyntheticEvent) {
    e.preventDefault();
    setPasswordError(null);
    setChanged(false);
    setPasswordBusy(true);
    try {
      await changePassword({ currentPassword: current, newPassword: next });
      setCurrent('');
      setNext('');
      setChanged(true);
    } catch (err) {
      setPasswordError(err);
    }
    setPasswordBusy(false);
  }

  return (
    <Dialog title="Your profile" onClose={onClose}>
      <form className={s.form} onSubmit={(e) => void saveProfile(e)}>
        <TextField
          label="Name"
          required
          maxLength={80}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <TextField label="Email" value={user.email} disabled />
        <TextField
          label="Timezone"
          required
          list="profile-timezones"
          value={timezone}
          onChange={(e) => {
            setTimezone(e.target.value);
          }}
        />
        <datalist id="profile-timezones">
          {zones.map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
        <ErrorNote error={error} />
        <DialogActions>
          <Button type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            Save
          </Button>
        </DialogActions>
      </form>
      <form
        className={`${s.form ?? ''} ${s.password ?? ''}`}
        onSubmit={(e) => void savePassword(e)}
      >
        <h3>Change password</h3>
        <TextField
          label="Current password"
          type="password"
          autoComplete="current-password"
          required
          value={current}
          onChange={(e) => {
            setCurrent(e.target.value);
          }}
        />
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={128}
          value={next}
          onChange={(e) => {
            setNext(e.target.value);
          }}
        />
        <ErrorNote error={passwordError} />
        {changed && (
          <p className={s.done} role="status">
            Password changed. Your other devices have been signed out.
          </p>
        )}
        <div>
          <Button type="submit" disabled={passwordBusy}>
            Change password
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
