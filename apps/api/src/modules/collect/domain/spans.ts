import type { Event, Span } from './types.js';

type Front = Omit<Span, 'start' | 'end' | 'device'> & { screen: string; full: boolean };

/** The laptop's browser extension doesn't know the window's class, so it sends this. */
const DESKTOP_CHROME = 'chrome-desktop';

/** Turns one device's log, oldest first, into stretches of use. `upTo` closes what is open. */
export function toSpans(device: string, events: readonly Event[], upTo: number): Span[] {
  const spans: Span[] = [];
  const sites = new Map<string, string>();
  /** An object, so that the compiler follows what the helpers below do to it. */
  const now: { front: Front | null } = { front: null };
  let since = 0;
  let last = 0;
  let idleSince: number | null = null;
  let paused: Front | null = null;
  let callSince: number | null = null;

  const push = (of: Omit<Span, 'start' | 'end' | 'device'>, start: number, end: number) => {
    const { app, name, site, detail } = of;
    if (end > start) spans.push({ device, start, end, app, name, site, detail });
  };
  const close = (at: number) => {
    if (now.front) push(now.front, since, at);
    now.front = null;
  };
  const open = (next: Front, at: number) => {
    close(at);
    now.front = next;
    since = at;
  };
  const siteFor = (app: string) =>
    sites.get(app) ?? (/chrome/i.test(app) ? (sites.get(DESKTOP_CHROME) ?? '') : '');
  const call = { app: 'call', name: 'Call', site: '', detail: '' };

  for (const e of events) {
    switch (e.t) {
      case 'open':
      case 'focus': {
        const app = e.app;
        if (!app) {
          close(e.ts);
          break;
        }
        const next: Front = {
          app,
          name: e.name ?? app,
          site: siteFor(app),
          detail: e.detail ?? '',
          screen: e.screen ?? '',
          full: e.full ?? false,
        };
        // Moving between screens of one app is the same stretch.
        if (
          now.front?.app === app &&
          now.front.detail === next.detail &&
          now.front.site === next.site
        ) {
          now.front.screen = next.screen;
          now.front.full = next.full;
        } else open(next, e.ts);
        break;
      }
      case 'pause':
        if (now.front?.app === e.app && now.front?.screen === (e.screen ?? '')) close(e.ts);
        break;
      case 'site': {
        if (!e.app) break;
        sites.set(e.app, e.site ?? '');
        const current = now.front;
        if (!current) break;
        const applies =
          current.app === e.app || (e.app === DESKTOP_CHROME && /chrome/i.test(current.app));
        if (applies && current.site !== (e.site ?? '')) {
          open({ ...current, site: e.site ?? '' }, e.ts);
        }
        break;
      }
      case 'screen_off':
      case 'shutdown':
      case 'off':
      case 'sleep':
        close(e.ts);
        paused = null;
        idleSince = null;
        break;
      case 'on':
      case 'startup':
        // Something was left open by a crash: it ends where the log last heard of it.
        close(last);
        paused = null;
        idleSince = null;
        break;
      case 'idle': {
        idleSince = e.since ?? e.ts;
        const current = now.front;
        // A full-screen window is a game or a video: no input is expected.
        if (current && !current.full) {
          paused = current;
          close(idleSince);
        }
        break;
      }
      case 'media':
        if (idleSince === null) break;
        if (e.playing && paused) {
          open(paused, idleSince);
          paused = null;
        } else if (!e.playing && now.front && !now.front.full) {
          paused = now.front;
          close(e.ts);
        }
        break;
      case 'active':
        idleSince = null;
        if (!now.front && paused) open(paused, e.ts);
        paused = null;
        break;
      case 'call_start':
        callSince ??= e.ts;
        break;
      case 'call_end':
        if (callSince !== null) push(call, callSince, e.ts);
        callSince = null;
        break;
    }
    last = e.ts;
  }
  close(upTo);
  if (callSince !== null) push(call, callSince, upTo);
  return spans;
}
