import { ChevronLeft, ChevronRight, Maximize, Minus, Plus } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react';
import s from './plan.module.css';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Somewhere the ‹ and › buttons go. */
export interface Stop {
  id: string;
  name: string;
  box: Box;
}

/** The part of the surface the controls lie over. */
export interface Inset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface View {
  x: number;
  y: number;
  k: number;
}

/** Below this size names are hard to read, so one stop is shown instead of everything. */
const READABLE = 0.72;
const clamp = (k: number) => Math.min(1.8, Math.max(0.25, k));

/**
 * A surface that can be dragged and zoomed. It opens on everything if that is readable, and
 * otherwise on one stop at a time. A change of `focus` brings that point to the middle.
 */
export function Stage({
  bounds,
  stops,
  start,
  inset,
  focus,
  whole,
  home,
  onStop,
  label,
  children,
}: {
  bounds: Box;
  stops: readonly Stop[];
  /** The stop to open on. */
  start?: string | undefined;
  inset: Inset;
  focus?: { x: number; y: number } | null;
  /** Pull back until everything shows. */
  whole?: boolean;
  /** A new value brings the stop being looked at back into frame. */
  home?: number | undefined;
  /** Which stop is being looked at, or null while everything shows. */
  onStop?: (id: string | null) => void;
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [gliding, setGliding] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const { top, right, bottom, left } = inset;

  const frame = useCallback(
    (box: Box, least: number): View => {
      const w = Math.max(120, size.width - left - right);
      const h = Math.max(120, size.height - top - bottom);
      const k = clamp(Math.max(least, Math.min(1.12, w / box.width, h / box.height)));
      return {
        k,
        x: left + w / 2 - (box.x + box.width / 2) * k,
        // What doesn't fit runs off the top, where the people are, and not the goals.
        y: Math.min(top + h / 2 - (box.y + box.height / 2) * k, top + h - (box.y + box.height) * k),
      };
    },
    [size.width, size.height, top, right, bottom, left],
  );
  const { x: bx, y: by, width: bw, height: bh } = bounds;
  const everything = useCallback(
    () => frame({ x: bx, y: by, width: bw, height: bh }, 0),
    [frame, bx, by, bw, bh],
  );
  const glide = (to: View | ((v: View) => View)) => {
    setGliding(true);
    setView(to);
  };

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      setSize({ width: el.clientWidth, height: el.clientHeight });
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => {
      seen.disconnect();
    };
  }, []);

  const opening = useRef({ stops, start, frame, everything });
  opening.current = { stops, start, frame, everything };
  // Only a new width or a different map is framed afresh. A panel opening over the side, or the
  // controls below growing a line, must not move what is being looked at.
  useLayoutEffect(() => {
    if (size.width === 0 || bw === 0) return;
    const { stops: to, start: id, frame: framed, everything: whole } = opening.current;
    const all = whole();
    const first = to.find((x) => x.id === id) ?? to[0];
    setView(all.k >= READABLE || !first ? all : framed(first.box, 0.5));
  }, [size.width, bw, bh]);

  useEffect(() => {
    if (!focus) return;
    setGliding(true);
    setView((v) => {
      const k = Math.max(v.k, 0.85);
      return {
        k,
        x: (left + size.width - right) / 2 - focus.x * k,
        y: (top + size.height - bottom) / 2 - focus.y * k,
      };
    });
    // Only a new place to go moves the view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  useEffect(() => {
    if (!whole) return;
    setGliding(true);
    setView(everything());
  }, [whole, everything]);

  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    setView((v) => {
      const k = clamp(v.k * factor);
      return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k };
    });
  }, []);
  const zoomMiddle = (factor: number) => {
    setGliding(true);
    zoomAt(factor, size.width / 2, size.height / 2);
  };

  // React's wheel listeners are passive, and zooming needs preventDefault. Scrolling up and down
  // zooms at the pointer, and sideways moves along the goals.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setGliding(false);
      // Some browsers count in lines and not pixels.
      const unit = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 33 : 1;
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        setView((v) => ({ ...v, x: v.x - e.deltaX * unit }));
        return;
      }
      const box = el.getBoundingClientRect();
      // A pinch on a touchpad arrives as small steps with Ctrl held.
      const speed = e.ctrlKey ? 0.006 : 0.0016;
      zoomAt(Math.exp(-e.deltaY * unit * speed), e.clientX - box.left, e.clientY - box.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
    };
  }, [zoomAt]);

  // The stop nearest the middle is the one being looked at.
  const middle = ((left + size.width - right) / 2 - view.x) / view.k;
  const away = (x: Stop) => Math.abs(x.box.x + x.box.width / 2 - middle);
  const at = stops.reduce((a, x, i) => (away(x) < away(stops[a] as Stop) ? i : a), 0);
  const crowded = stops.length > 1 && (everything().k < READABLE || view.k > everything().k * 1.15);
  const go = (to: number) => {
    const stop = stops[to];
    if (stop) glide(frame(stop.box, 0.5));
  };

  const near = size.width === 0 || view.k <= everything().k * 1.15 ? null : (stops[at]?.id ?? null);
  useEffect(() => {
    onStop?.(near);
  }, [near, onStop]);
  useEffect(() => {
    if (home !== undefined) go(at);
    // Only a new request moves the view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home]);

  const keys = useRef<(e: KeyboardEvent) => void>(undefined);
  keys.current = (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by || !crowded || (e.target as Element).closest('input, textarea, [role=slider]')) return;
    e.preventDefault();
    go(at + by);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current?.(e);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  function move(e: PointerEvent) {
    const el = ref.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${String(e.clientX - box.left)}px`);
    el.style.setProperty('--my', `${String(e.clientY - box.top)}px`);
    const from = pointers.current.get(e.pointerId);
    if (!from) return;
    const to = { x: e.clientX, y: e.clientY };
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, to);
    if (!other) {
      setView((v) => ({ ...v, x: v.x + to.x - from.x, y: v.y + to.y - from.y }));
      return;
    }
    const was = Math.hypot(from.x - other.x, from.y - other.y);
    const now = Math.hypot(to.x - other.x, to.y - other.y);
    if (was > 0) {
      zoomAt(now / was, (to.x + other.x) / 2 - box.left, (to.y + other.y) / 2 - box.top);
    }
  }
  const release = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };
  const before = stops[at - 1];
  const after = stops[at + 1];
  const drift = (n: number) => String(Math.max(-150, Math.min(150, n * 0.09)));

  return (
    <div
      ref={ref}
      className={s.stage}
      data-gliding={gliding || undefined}
      onPointerDown={(e) => {
        // Nodes and buttons handle their own presses.
        if ((e.target as Element).closest('[data-node], button')) return;
        setGliding(false);
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      onDoubleClick={(e) => {
        if (!(e.target as Element).closest('[data-node], button')) glide(everything());
      }}
    >
      <div
        className={s.stars}
        style={{ transform: `translate(${drift(view.x)}px, ${drift(view.y)}px)` }}
      />
      <div className={s.spot} />
      <svg width="100%" height="100%" role="group" aria-label={label}>
        <g
          className={s.world}
          style={{
            transform: `translate(${String(view.x)}px, ${String(view.y)}px) scale(${String(view.k)})`,
          }}
        >
          {children}
        </g>
      </svg>
      {crowded && (
        <div
          className={s.pager}
          style={{ bottom: bottom - 48, left, right }}
          role="group"
          aria-label="Main goals"
        >
          <button
            type="button"
            disabled={!before}
            aria-label={before ? `Go to ${before.name}` : 'No goal before this one'}
            onClick={() => {
              go(at - 1);
            }}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            className={s.here}
            onClick={() => {
              go(at);
            }}
          >
            <span key={stops[at]?.id}>{stops[at]?.name}</span>
            <i>
              {stops.map((x, i) => (
                <b key={x.id} data-on={i === at || undefined} />
              ))}
            </i>
          </button>
          <button
            type="button"
            disabled={!after}
            aria-label={after ? `Go to ${after.name}` : 'No goal after this one'}
            onClick={() => {
              go(at + 1);
            }}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      )}
      <div className={s.zoom} style={{ bottom: bottom - 45 }}>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => {
            zoomMiddle(1 / 1.25);
          }}
        >
          <Minus size={15} />
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => {
            zoomMiddle(1.25);
          }}
        >
          <Plus size={15} />
        </button>
        <button
          type="button"
          aria-label="Show everything"
          onClick={() => {
            glide(everything());
          }}
        >
          <Maximize size={14} />
        </button>
      </div>
    </div>
  );
}
