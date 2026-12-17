import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import s from './ui.module.css';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** A modal on the native <dialog>, which gives focus trapping and Esc for free. Mount to open. */
export function Dialog({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  // Rendered into <body>, so a dialog opened from inside another one's form isn't nested in it.
  // React still bubbles events through the portal, so Esc is stopped here or it would close both.
  return createPortal(
    <dialog
      ref={ref}
      className={s.dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={s.dialogHead}>
        <h2 className={s.dialogTitle}>{title}</h2>
        <Button icon onClick={onClose} aria-label="Close">
          <X size={18} />
        </Button>
      </div>
      <div className={s.dialogBody}>{children}</div>
    </dialog>,
    document.body,
  );
}

export function DialogActions({ children }: { children: ReactNode }) {
  return <div className={s.actions}>{children}</div>;
}
