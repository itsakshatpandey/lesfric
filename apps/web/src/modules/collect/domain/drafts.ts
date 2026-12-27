import type { CollectDraft as Draft } from '@lesfric/contracts';

/** A change to the drafts made on screen, before anything is approved. */
export type Edit = { kind: 'join'; key: string } | { kind: 'split'; key: string; at: string };

const length = (d: { start: string; end: string }) => Date.parse(d.end) - Date.parse(d.start);

function join(a: Draft, b: Draft): Draft {
  const seen = new Set(a.existing.map((e) => e.id));
  const detours = new Map<string, Draft['detours'][number]>();
  for (const d of [...a.detours, ...b.detours]) {
    const was = detours.get(d.label);
    detours.set(d.label, {
      label: d.label,
      seconds: (was?.seconds ?? 0) + d.seconds,
      counted: (was?.counted ?? false) || d.counted,
    });
  }
  return {
    ...a,
    end: b.end,
    focus: Math.round((a.focus * length(a) + b.focus * length(b)) / (length(a) + length(b))),
    detours: [...detours.values()],
    devices: [...new Set([...a.devices, ...b.devices])],
    also: [...new Set([...a.also, ...b.also])],
    existing: [...a.existing, ...b.existing.filter((e) => !seen.has(e.id))],
    covered: a.covered && b.covered,
  };
}

export const draftKey = (d: Pick<Draft, 'deviceId' | 'start'>) => `${d.deviceId} ${d.start}`;

/** The next draft of the same device, which is the one that can be joined on. */
export const nextOnDevice = (drafts: readonly Draft[], draft: Draft) =>
  drafts.slice(drafts.indexOf(draft) + 1).find((d) => d.deviceId === draft.deviceId);

/** Drafts of other devices that cover some of the same time. */
export const rivals = (drafts: readonly Draft[], draft: Draft) =>
  drafts.filter((d) => d.deviceId !== draft.deviceId && d.start < draft.end && d.end > draft.start);

export function applyEdits(drafts: readonly Draft[], edits: readonly Edit[]): Draft[] {
  let out = [...drafts];
  for (const edit of edits) {
    const i = out.findIndex((d) => draftKey(d) === edit.key);
    const draft = out[i];
    if (!draft) continue;
    if (edit.kind === 'join') {
      const next = nextOnDevice(out, draft);
      if (next) {
        out = out.filter((d) => d !== next).map((d) => (d === draft ? join(draft, next) : d));
      }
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
    .filter((d) => d.counted && d.seconds >= 30)
    .map((d) => `${d.label} ${String(Math.max(1, Math.round(d.seconds / 60)))} min`);
  return parts.length ? `Distracted by ${parts.join(', ')}` : '';
}
