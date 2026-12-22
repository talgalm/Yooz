import crypto from 'crypto';
import os from 'os';
import { Lease } from '../models';

export const LEASE_TTL_MS = 90_000;
export const LEASE_RENEW_MS = 30_000;
const LEADER_LEASE = 'leader';
const LEASE_WAIT_MS = 5_000;
const STEP_DOWN_WAIT_MS = 1_000;

export const INSTANCE_ID = `${os.hostname()}:${process.pid}:${crypto.randomBytes(4).toString('hex')}`;

export const leaseEnd = (now = new Date(), ttlMs = LEASE_TTL_MS): Date => new Date(now.getTime() + ttlMs);

export interface LeasedRow {
  leaseUntil?: Date | null;
  updatedAt?: Date | null;
}

export function leaseExpired(row: LeasedRow, now: Date): boolean {
  if (row.leaseUntil) return row.leaseUntil <= now;
  return Boolean(row.updatedAt && row.updatedAt.getTime() <= now.getTime() - LEASE_TTL_MS);
}

export function freeLease(now: Date): Record<string, unknown> {
  return { $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }] };
}

export const hourOf = (now: Date): string => now.toISOString().slice(0, 13);

function isDuplicateKey(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { code?: number }).code === 11000);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function acquireLease(name: string, ttlMs = LEASE_TTL_MS, now = new Date(), holder = INSTANCE_ID): Promise<boolean> {
  try {
    await Lease.updateOne({ _id: name, $or: [{ holder }, { expiresAt: { $lte: now } }] }, { $set: { holder, expiresAt: leaseEnd(now, ttlMs) } }, { upsert: true });
    return true;
  } catch (err) {
    if (isDuplicateKey(err)) return false;
    throw err;
  }
}

export async function renewLease(name: string, until = leaseEnd(), holder = INSTANCE_ID): Promise<boolean> {
  const renewed = await Lease.updateOne({ _id: name, holder }, { $set: { expiresAt: until } });
  return renewed.matchedCount > 0;
}

export async function releaseLease(name: string, holder = INSTANCE_ID): Promise<void> {
  await Lease.deleteOne({ _id: name, holder });
}

export async function claimPeriod(name: string, period: string, now = new Date()): Promise<boolean> {
  try {
    await Lease.updateOne({ _id: name, period: { $ne: period } }, { $set: { period, holder: INSTANCE_ID, expiresAt: now } }, { upsert: true });
    return true;
  } catch (err) {
    if (isDuplicateKey(err)) return false;
    throw err;
  }
}

type Refresh = (until: Date) => Promise<unknown>;
const kept = new Set<Refresh>();

export function keepLeased(refresh: Refresh): () => void {
  kept.add(refresh);
  const timer = setInterval(() => {
    refresh(leaseEnd()).catch((err) => console.error('[leases] renewing a lease failed', err));
  }, LEASE_RENEW_MS);
  timer.unref();
  return () => {
    clearInterval(timer);
    kept.delete(refresh);
  };
}

export async function whileLeased<T>(name: string, work: () => Promise<T>): Promise<T> {
  const holder = `${INSTANCE_ID}#${crypto.randomUUID()}`;
  while (!(await acquireLease(name, LEASE_TTL_MS, new Date(), holder))) await wait(LEASE_WAIT_MS);
  const stop = keepLeased((until) => renewLease(name, until, holder));
  try {
    return await work();
  } finally {
    stop();
    await releaseLease(name, holder).catch((err) => console.error('[leases] releasing a lease failed', name, err));
  }
}

export function holdLease(prefix: string): () => Promise<void> {
  const name = `${prefix}${crypto.randomUUID()}`;
  const held = acquireLease(name).catch((err) => console.error('[leases] taking a lease failed', name, err));
  const stop = keepLeased((until) => renewLease(name, until));
  let released: Promise<void> | null = null;
  return () => {
    released ??= held
      .then(() => {
        stop();
        return releaseLease(name);
      })
      .catch((err) => console.error('[leases] releasing a lease failed', name, err));
    return released;
  };
}

export async function anyLeaseHeld(prefix: string, now = new Date()): Promise<boolean> {
  return Boolean(await Lease.exists({ _id: { $regex: `^${escapeRegex(prefix)}` }, expiresAt: { $gt: now } }));
}

export async function takeExpiredLeases(prefix: string, now = new Date()): Promise<string[]> {
  const expired = await Lease.find({ _id: { $regex: `^${escapeRegex(prefix)}` }, expiresAt: { $lte: now } }, { _id: 1 }).lean();
  const taken: string[] = [];
  for (const lease of expired) {
    const removed = await Lease.deleteOne({ _id: lease._id, expiresAt: { $lte: now } });
    if (removed.deletedCount > 0) taken.push(lease._id);
  }
  return taken;
}

let leaderUntil = 0;
const leaderJobs: (() => unknown)[] = [];

export const isLeader = (now = Date.now()): boolean => leaderUntil > now;

function runJob(job: () => unknown): void {
  Promise.resolve()
    .then(job)
    .catch((err) => console.error('[leases] a leader job failed', err));
}

export function onlyLeader(job: () => unknown): () => void {
  return () => {
    if (isLeader()) runJob(job);
  };
}

export function onLeadership(job: () => unknown): void {
  leaderJobs.push(job);
  if (isLeader()) runJob(job);
}

async function checkLeadership(): Promise<void> {
  const now = new Date();
  const was = isLeader(now.getTime());
  try {
    leaderUntil = (await acquireLease(LEADER_LEASE, LEASE_TTL_MS, now)) ? leaseEnd(now).getTime() : 0;
  } catch (err) {
    console.error('[leases] checking the leader lease failed', err);
  }
  const leads = isLeader();
  if (leads === was) return;
  console.log(`[leases] ${INSTANCE_ID} ${leads ? 'now runs' : 'no longer runs'} the timers and sweeps`);
  if (leads) for (const job of leaderJobs) runJob(job);
}

async function stepDown(): Promise<void> {
  const led = isLeader();
  leaderUntil = 0;
  const expired = new Date(0);
  const releases = [...kept].map((refresh) => refresh(expired));
  if (led) releases.push(releaseLease(LEADER_LEASE));
  await Promise.race([Promise.allSettled(releases), wait(STEP_DOWN_WAIT_MS)]);
}

export async function startLeadership(): Promise<void> {
  await checkLeadership();
  setInterval(() => void checkLeadership(), LEASE_RENEW_MS).unref();
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      void stepDown().finally(() => process.exit(0));
    });
  }
}
