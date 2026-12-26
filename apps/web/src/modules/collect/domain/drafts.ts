import type { CollectDraft as Draft } from '@lesfric/contracts';

/** A change to the drafts made on screen, before anything is approved. */
export type Edit = { kind: 'join'; start: string } | { kind: 'split'; start: string; at: string };

const length = (d: { start: string; end: string }) => Date.parse(d.end) - Date.parse(d.start);

function join(a: Draft, b: Draft): Draft {
  const seen = new Set(a.existing.map((e) => e.id));
  const detours = new Map<string, number>();
  for (const d of [...a.detours, ...b.detours]) {
    detours.set(d.label, (detours.get(d.label) ?? 0) + d.seconds);
  }
  return {
    ...a,
    end: b.end,
    focus: Math.round((a.focus * length(a) + b.focus * length(b)) / (length(a) + length(b))),
    detours: [...detours].map(([label, seconds]) => ({ label, seconds })),
    devices: [...new Set([...a.devices, ...b.devices])],
    also: [...new Set([...a.also, ...b.also])],
    existing: [...a.existing, ...b.existing.filter((e) => !seen.has(e.id))],
    covered: a.covered && b.covered,
  };
}

export function applyEdits(drafts: readonly Draft[], edits: readonly Edit[]): Draft[] {
  let out = [...drafts];
  for (const edit of edits) {
    const i = out.findIndex((d) => d.start === edit.start);
    const draft = out[i];
    if (!draft) continue;
    if (edit.kind === 'join') {
      const next = out[i + 1];
      if (next) out.splice(i, 2, join(draft, next));
    } else if (edit.at > draft.start && edit.at < draft.end) {
      out = [
        ...out.slice(0, i),
        { ...draft, end: edit.at },
        { ...draft, start: edit.at },
        ...out.slice(i + 1),
      ];
    }
  }
  return out;
}

export function describeDetours(detours: Draft['detours']): string {
  const parts = detours
    .filter((d) => d.seconds >= 30)
    .map((d) => `${d.label} ${String(Math.max(1, Math.round(d.seconds / 60)))} min`);
  return parts.length ? `Distracted by ${parts.join(', ')}` : '';
}
