import { Pencil } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { Button } from './Button';
import { Dialog, DialogActions } from './Dialog';
import s from './detail.module.css';

/** A read-only look at one record, with a button that switches over to editing it. */
export function ViewDialog({
  title,
  onClose,
  onEdit,
  actions,
  children,
}: {
  title: string;
  onClose: () => void;
  onEdit?: (() => void) | undefined;
  /** More buttons, next to Edit. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <div className={s.view}>{children}</div>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        {actions}
        {onEdit && (
          <Button variant="primary" onClick={onEdit}>
            <Pencil size={15} />
            Edit
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

/** What the record is, in big letters, with a dot in its colour when it has one. */
export function Heading({
  title,
  color,
  sub,
}: {
  title: string;
  color?: string | undefined;
  sub?: string | undefined;
}) {
  return (
    <>
      <div className={s.head}>
        {color && <i style={{ '--color': color } as CSSProperties} />}
        <h3>{title}</h3>
      </div>
      {sub && <p className={s.sub}>{sub}</p>}
    </>
  );
}

/** Text as it was written, line breaks and all. */
export function Prose({ text }: { text: string }) {
  return <p className={s.prose}>{text}</p>;
}

export function Facts({ children }: { children: ReactNode }) {
  return <dl className={s.facts}>{children}</dl>;
}

/** A labelled value. Nothing is shown when there is nothing to put in it. */
export function Fact({ label, children }: { label: string; children?: ReactNode }) {
  if (children === undefined || children === null || children === false || children === '') {
    return null;
  }
  return (
    <div className={s.fact}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function Tags({ children }: { children: ReactNode }) {
  return <ul className={s.tags}>{children}</ul>;
}

export const detailStyles = s;
