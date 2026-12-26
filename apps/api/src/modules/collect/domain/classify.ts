import type { Match, Piece, Rule, Settings, Span } from './types.js';

/** Never counted unless a rule says otherwise: home screens and system surfaces. */
const IGNORED =
  /launcher|systemui|com\.miui\.home|packageinstaller|permissioncontroller|^android$|^dev\.collect$|gnome-shell|com\.android\.settings|org\.gnome\.settings/i;
/** Tools that belong to whatever is being done around them. */
const HELPERS =
  /nautilus|ptyxis|gnome-terminal|console|zenity|documentsui|fileexplorer|myfiles|calculator|inputmethod|googlequicksearchbox|^com\.google\.android\.gms$/i;
const HELPER_SITES = new Set(['google.com', 'accounts.google.com', 'chatgpt.com']);

const siteMatches = (site: string, value: string) => site === value || site.endsWith(`.${value}`);

/** A rule on what is open wins over one on the site, which wins over one on the app. */
export function ruleFor(span: Span, rules: readonly Rule[]): Rule | null {
  const by = (kind: Match['by'], test: (value: string) => boolean) =>
    rules.find((r) => r.match.by === kind && test(r.match.value.toLowerCase()));
  return (
    (span.detail ? by('detail', (v) => span.detail.toLowerCase().includes(v)) : undefined) ??
    (span.site ? by('site', (v) => siteMatches(span.site, v)) : undefined) ??
    // A browser on an unknown site is mapped by its app rule.
    by('app', (v) => span.app.toLowerCase() === v) ??
    null
  );
}

export function identityOf(span: Span): Match {
  if (span.detail) return { by: 'detail', value: span.detail };
  if (span.site) return { by: 'site', value: span.site };
  return { by: 'app', value: span.app };
}

type Classified = Omit<Piece, 'start' | 'end' | 'also' | 'device'>;

/** Null for what isn't counted. */
export function classify(span: Span, rules: readonly Rule[]): Classified | null {
  const rule = ruleFor(span, rules);
  if (rule?.kind === 'ignore' || (!rule && IGNORED.test(span.app))) return null;
  const match = identityOf(span);
  const helper =
    rule?.kind === 'helper' ||
    (!rule && (span.site ? HELPER_SITES.has(span.site) : HELPERS.test(span.app)));
  return {
    key: rule?.taskId ? `task:${rule.taskId}` : `${match.by}:${match.value}`,
    label: rule?.label || span.detail || span.site || span.name,
    helper,
    rule,
    match,
    categoryId: rule?.categoryId ?? null,
  };
}

/**
 * Lays all devices on one line. A call beats everything; otherwise the thing opened last wins,
 * and what else was open is noted. Time is never counted twice.
 */
export function mergeDevices(spans: readonly Span[], rules: readonly Rule[]): Piece[] {
  const items = spans.flatMap((span) => {
    const c = classify(span, rules);
    return c ? [{ span, c }] : [];
  });
  items.sort((a, b) => a.span.start - b.span.start);
  const cuts = [...new Set(items.flatMap((i) => [i.span.start, i.span.end]))].sort((a, b) => a - b);
  const pieces: Piece[] = [];
  let active: typeof items = [];
  let next = 0;
  for (let i = 0; i + 1 < cuts.length; i++) {
    const start = cuts[i] as number;
    const end = cuts[i + 1] as number;
    for (let item = items[next]; item && item.span.start <= start; item = items[++next]) {
      active.push(item);
    }
    active = active.filter((a) => a.span.end > start);
    const calls = active.filter((a) => a.span.app === 'call');
    const winner = calls.at(-1) ?? active.at(-1);
    if (!winner) continue;
    const also = [...new Set(active.filter((a) => a !== winner).map((a) => a.c.label))];
    const prev = pieces.at(-1);
    if (
      prev &&
      prev.end === start &&
      prev.key === winner.c.key &&
      prev.device === winner.span.device
    ) {
      prev.end = end;
      prev.also = [...new Set([...prev.also, ...also])];
    } else pieces.push({ ...winner.c, start, end, device: winner.span.device, also });
  }
  return pieces;
}

/** For rules such as "a long chat is talking": sets the category by how long it went on. */
export function applyDurations(pieces: readonly Piece[], settings: Settings): Piece[] {
  const gap = settings.returnMinutes * 60_000;
  const out = pieces.map((p) => ({ ...p }));
  const runs = new Map<string, Piece[]>();
  const settle = (run: Piece[]) => {
    const rule = run[0]?.rule;
    if (!rule?.minMinutes) return;
    const ms = run.reduce((sum, p) => sum + p.end - p.start, 0);
    const categoryId = ms >= rule.minMinutes * 60_000 ? rule.categoryId : rule.shortCategoryId;
    for (const p of run) p.categoryId = categoryId;
  };
  for (const p of out) {
    if (!p.rule?.minMinutes) continue;
    const run = runs.get(p.key);
    const prev = run?.at(-1);
    if (run && prev && p.start - prev.end <= gap) run.push(p);
    else {
      if (run) settle(run);
      runs.set(p.key, [p]);
    }
  }
  for (const run of runs.values()) settle(run);
  return out;
}
