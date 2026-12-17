import { MoreHorizontal } from 'lucide-react';
import { useId, useRef, type ReactNode } from 'react';
import { Button } from './Button';
import s from './ui.module.css';

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  onSelect: () => void;
}

/** An overflow menu on the native popover API (light dismiss and Esc included). */
export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const id = useId();
  const trigger = useRef<HTMLSpanElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  return (
    <span className={s.menuWrap} ref={trigger}>
      <Button
        variant="ghost"
        icon
        aria-label={label}
        popoverTarget={id}
        onClick={() => {
          const box = trigger.current?.getBoundingClientRect();
          if (!box || !menu.current) return;
          const height = items.length * 40 + 12;
          const below = box.bottom + 4 + height < window.innerHeight;
          menu.current.style.top = `${String(below ? box.bottom + 4 : box.top - height - 4)}px`;
          menu.current.style.left = `${String(Math.max(8, box.right - 200))}px`;
        }}
      >
        <MoreHorizontal size={18} />
      </Button>
      <div id={id} ref={menu} popover="auto" className={s.menu}>
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            className={s.menuItem}
            data-danger={item.danger || undefined}
            onClick={() => {
              menu.current?.hidePopover();
              item.onSelect();
            }}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>
    </span>
  );
}
