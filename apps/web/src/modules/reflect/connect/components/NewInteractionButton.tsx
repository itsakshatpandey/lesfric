import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { InteractionDialog } from './InteractionDialog';

/** Records a standalone interaction on `date`. Used on the time tracker. */
export function NewInteractionButton({ date, iconOnly }: { date: string; iconOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        {...(iconOnly && { icon: true, title: 'Interaction', 'aria-label': 'Interaction' })}
        onClick={() => {
          setOpen(true);
        }}
      >
        <UserPlus size={17} />
        {!iconOnly && 'Interaction'}
      </Button>
      {open && (
        <InteractionDialog
          mode={{ kind: 'create', date }}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
