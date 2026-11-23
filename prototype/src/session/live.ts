/**
 * WHAT A SESSION IS DOING RIGHT NOW — kept in memory so a page that reloads can pick the work up again.
 *
 * A long step (the quick check of the flows, writing the cases, the run) streams to the request that started
 * it. When that page reloads, the stream is gone but the work goes on. So every step also writes its events
 * here: the home screen asks "is anything going on?" (busyOf) and re-attaches (attach) — it gets what was
 * said so far, then everything new, until the step ends.
 *
 * Only the latest browser picture is kept (a picture a second would fill memory), and the list is capped.
 */
export interface LiveEvent { type: string; [k: string]: unknown }
type Listener = (e: LiveEvent) => void;

interface Live { action: string; since: string; events: LiveEvent[]; frame: LiveEvent | null; listeners: Set<Listener>; done: boolean }

const live = new Map<string, Live>();
const CAP = 1500;

/** A step starts. False when the session is already busy with another one. */
export function begin(sessionId: string, action: string): boolean {
  const cur = live.get(sessionId);
  if (cur && !cur.done) return false;
  live.set(sessionId, { action, since: new Date().toISOString(), events: [], frame: null, listeners: new Set(), done: false });
  return true;
}

export function push(sessionId: string, e: LiveEvent): void {
  const l = live.get(sessionId);
  if (!l || l.done) return;
  if (e.type === "frame") l.frame = e;
  else { l.events.push(e); if (l.events.length > CAP) l.events.splice(0, l.events.length - CAP); }
  for (const fn of l.listeners) { try { fn(e); } catch { /* a closed page */ } }
}

export function end(sessionId: string): void {
  const l = live.get(sessionId);
  if (!l || l.done) return;
  l.done = true;
  for (const fn of l.listeners) { try { fn({ type: "end" }); } catch { /* a closed page */ } }
  l.listeners.clear();
}

export function busyOf(sessionId: string): { action: string; since: string } | null {
  const l = live.get(sessionId);
  return l && !l.done ? { action: l.action, since: l.since } : null;
}

/** Everything said so far, then everything new. Returns the un-attach; null when nothing is going on. */
export function attach(sessionId: string, fn: Listener): (() => void) | null {
  const l = live.get(sessionId);
  if (!l || l.done) return null;
  for (const e of l.events) fn(e);
  if (l.frame) fn(l.frame);
  l.listeners.add(fn);
  return () => { l.listeners.delete(fn); };
}
