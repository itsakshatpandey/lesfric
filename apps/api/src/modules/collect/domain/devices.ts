import type { Device, Event } from './types.js';

export interface Uploaded extends Event {
  deviceId: string;
}

/**
 * One device per name and platform. A reinstall, or a second tracker on the same phone, signs
 * in under a new id and reports the same history again, which would show everything twice. The
 * id heard from last stands for them all, and a row both sent is kept once.
 */
export function oneEach<E extends Uploaded>(devices: readonly Device[], events: readonly E[]) {
  const latest = new Map<string, Device>();
  const key = (d: Device) => `${d.platform} ${d.name}`;
  for (const d of [...devices].sort((a, b) => a.upTo - b.upTo)) latest.set(key(d), d);
  const ids = new Map(devices.map((d) => [d.id, latest.get(key(d))?.id ?? d.id]));
  const idOf = (id: string) => ids.get(id) ?? id;

  const seen = new Set<string>();
  const rows = events.flatMap((e) => {
    const deviceId = idOf(e.deviceId);
    const row = JSON.stringify([deviceId, e.ts, e.t, e.app, e.screen, e.site, e.detail]);
    if (seen.has(row)) return [];
    seen.add(row);
    return [{ ...e, deviceId }];
  });
  // In an order that doesn't depend on which was heard from last.
  const list = [...latest.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
  );
  return { devices: list, events: rows, idOf };
}
