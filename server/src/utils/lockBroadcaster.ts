import type { Response } from 'express';
import { Activity } from '../models';

const LOCK_POLL_MS = 3_000;
const subscribers = new Map<string, Set<Response>>();
const lastSent = new Map<string, number | null>();
let poller: ReturnType<typeof setInterval> | null = null;

export const lockOf = (value: unknown): number | null => (typeof value === 'number' ? value : null);

export function changedLocks(sent: ReadonlyMap<string, number | null>, current: { code: string; lockedFromIndex?: unknown }[]): [string, number | null][] {
  return current.flatMap((activity): [string, number | null][] => {
    const locked = lockOf(activity.lockedFromIndex);
    return sent.has(activity.code) && sent.get(activity.code) === locked ? [] : [[activity.code, locked]];
  });
}

async function pollLocks(): Promise<void> {
  const codes = [...subscribers.keys()];
  if (codes.length === 0) return;
  const activities = await Activity.find({ code: { $in: codes } }, { code: 1, lockedFromIndex: 1 }).lean();
  for (const [code, locked] of changedLocks(lastSent, activities)) broadcastLock(code, locked);
}

export function subscribe(activityCode: string, res: Response, lockedFromIndex: number | null): () => void {
  let set = subscribers.get(activityCode);
  if (!set) {
    set = new Set();
    subscribers.set(activityCode, set);
    lastSent.set(activityCode, lockedFromIndex);
  }
  set.add(res);
  if (!poller) {
    poller = setInterval(() => {
      pollLocks().catch((err) => console.error('[locks] reading station locks failed', err));
    }, LOCK_POLL_MS);
    poller.unref();
  }

  return () => {
    const s = subscribers.get(activityCode);
    if (!s) return;
    s.delete(res);
    if (s.size === 0) {
      subscribers.delete(activityCode);
      lastSent.delete(activityCode);
    }
    if (subscribers.size === 0 && poller) {
      clearInterval(poller);
      poller = null;
    }
  };
}

export function broadcastLock(activityCode: string, lockedFromIndex: number | null): void {
  const set = subscribers.get(activityCode);
  if (!set || set.size === 0) return;
  lastSent.set(activityCode, lockedFromIndex);
  const payload = JSON.stringify({ lockedFromIndex });
  for (const res of set) {
    try {
      res.write(`event: lock\ndata: ${payload}\n\n`);
    } catch {
    }
  }
}

export function sendLockEvent(res: Response, lockedFromIndex: number | null): void {
  const payload = JSON.stringify({ lockedFromIndex });
  res.write(`event: lock\ndata: ${payload}\n\n`);
}
