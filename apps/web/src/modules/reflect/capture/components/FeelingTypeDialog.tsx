import { Check } from 'lucide-react';
import { useState, type CSSProperties, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextField } from '../../../../shared/ui/Field';
import type { FeelingType } from '../api/capture-api';
import { feelingSwatches, tones, toneNumber } from '../domain/feelings';
import { useSaveFeelingType } from '../hooks/queries';
import s from './feelings.module.css';

interface Props {
  /** The feeling to edit. Without one, the dialog creates a feeling. */
  type?: FeelingType;
  onClose: () => void;
  onSaved?: (type: FeelingType) => void;
}

/** Name, colour and tone of one of the user's feelings. */
export function FeelingTypeDialog({ type, onClose, onSaved }: Props) {
  const save = useSaveFeelingType();
  const [name, setName] = useState(type?.name ?? '');
  const [color, setColor] = useState(type?.color ?? feelingSwatches[0] ?? '#7f9f74');
  const [tone, setTone] = useState(type?.tone ?? 0);
  const valid = /^#[0-9a-fA-F]{6}$/.test(color);

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    // This can be opened from inside another form, which must not submit too.
    e.stopPropagation();
    if (!name.trim() || !valid) return;
    const fields = { name: name.trim(), color, tone };
    save.mutate(type ? { id: type.id, patch: fields } : { input: fields }, {
      onSuccess: (saved) => {
        onSaved?.(saved);
        onClose();
      },
    });
  }

  return (
    <Dialog title={type ? `Edit “${type.name}”` : 'New feeling category'} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        <TextField
          label="Name"
          required
          autoFocus
          maxLength={60}
          placeholder="Joy, irritated, at ease…"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <div className={s.group}>
          <span>Colour</span>
          <div className={s.swatches} role="group" aria-label="Colour">
            {feelingSwatches.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={hex}
                aria-pressed={hex === color.toLowerCase()}
                style={{ '--swatch': hex } as CSSProperties}
                onClick={() => {
                  setColor(hex);
                }}
              >
                {hex === color.toLowerCase() && <Check size={15} strokeWidth={3} />}
              </button>
            ))}
          </div>
          <div className={s.hex}>
            <i style={{ '--swatch': valid ? color : 'transparent' } as CSSProperties} />
            <TextField
              label="Or any hex colour"
              maxLength={7}
              value={color}
              onChange={(e) => {
                setColor(e.target.value);
              }}
            />
          </div>
        </div>
        <div className={s.group}>
          <span>How good does it feel? This is what mood stats use.</span>
          <div className={s.tones} role="group" aria-label="Tone">
            {tones.map((t) => (
              <button
                key={t.value}
                type="button"
                aria-pressed={t.value === tone}
                onClick={() => {
                  setTone(t.value);
                }}
              >
                {t.label} {toneNumber(t.value)}
              </button>
            ))}
          </div>
        </div>
        <ErrorNote error={save.error} />
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={save.isPending || !valid}>
            {type ? 'Save' : 'Add category'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
