import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { Lease } from '../models';
import { acquireLease, claimPeriod, hourOf, LEASE_TTL_MS, leaseExpired, releaseLease, renewLease, whileLeased } from './leases';
import { organizationOfHold } from './topicAssignment';
import { changedLocks } from '../utils/lockBroadcaster';

type Row = { _id: string; holder: string; expiresAt: Date; period?: string };
type Filter = Record<string, unknown>;

function matches(row: Row, filter: Filter): boolean {
  return Object.entries(filter).every(([key, condition]) => {
    if (key === '$or') return (condition as Filter[]).some((part) => matches(row, part));
    const value = row[key as keyof Row];
    if (condition && typeof condition === 'object' && !(condition instanceof Date)) {
      const operators = condition as { $lte?: Date; $ne?: unknown };
      if (operators.$lte) return value instanceof Date && value <= operators.$lte;
      if ('$ne' in operators) return value !== operators.$ne;
    }
    return value === condition;
  });
}

function fakeLeases(): Map<string, Row> {
  const rows = new Map<string, Row>();
  mock.method(Lease, 'updateOne', (async (filter: Filter & { _id: string }, update: { $set: Partial<Row> }, options?: { upsert?: boolean }) => {
    const row = rows.get(filter._id);
    if (row && matches(row, filter)) {
      Object.assign(row, update.$set);
      return { matchedCount: 1 };
    }
    if (!options?.upsert) return { matchedCount: 0 };
    if (row) throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
    rows.set(filter._id, { _id: filter._id, ...update.$set } as Row);
    return { matchedCount: 0 };
  }) as never);
  mock.method(Lease, 'deleteOne', (async (filter: Filter & { _id: string }) => {
    const row = rows.get(filter._id);
    if (!row || !matches(row, filter)) return { deletedCount: 0 };
    rows.delete(filter._id);
    return { deletedCount: 1 };
  }) as never);
  return rows;
}

const flush = () => new Promise((resolve) => setImmediate(resolve));
const at = (iso: string) => new Date(iso);

afterEach(() => {
  mock.restoreAll();
  mock.timers.reset();
});

test('a lease belongs to one instance until it expires, then the next instance takes it over', async () => {
  fakeLeases();
  const start = at('2026-12-18T10:00:00Z');
  assert.equal(await acquireLease('leader', LEASE_TTL_MS, start, 'a'), true);
  assert.equal(await acquireLease('leader', LEASE_TTL_MS, at('2026-12-18T10:00:30Z'), 'b'), false);
  assert.equal(await acquireLease('leader', LEASE_TTL_MS, at('2026-12-18T10:00:30Z'), 'a'), true);
  assert.equal(await acquireLease('leader', LEASE_TTL_MS, at('2026-12-18T10:01:59Z'), 'b'), false);
  assert.equal(await acquireLease('leader', LEASE_TTL_MS, at('2026-12-18T10:02:00Z'), 'b'), true);
  assert.equal(await renewLease('leader', at('2026-12-18T10:03:00Z'), 'a'), false);
  assert.equal(await acquireLease('leader', LEASE_TTL_MS, at('2026-12-18T10:02:10Z'), 'a'), false);
});

test('only the holder can release a lease, and a released lease is free at once', async () => {
  const rows = fakeLeases();
  const now = at('2026-12-18T10:00:00Z');
  await acquireLease('topics:org', LEASE_TTL_MS, now, 'a');
  await releaseLease('topics:org', 'b');
  assert.equal(rows.get('topics:org')?.holder, 'a');
  assert.equal(await acquireLease('topics:org', LEASE_TTL_MS, now, 'b'), false);
  await releaseLease('topics:org', 'a');
  assert.equal(await acquireLease('topics:org', LEASE_TTL_MS, now, 'b'), true);
});

test('the hourly sweep is claimed once in each hour, whichever instance asks first', async () => {
  fakeLeases();
  const tenOClock = at('2026-12-18T10:00:20Z');
  assert.equal(await claimPeriod('hourly-sweep', hourOf(tenOClock), tenOClock), true);
  assert.equal(await claimPeriod('hourly-sweep', hourOf(at('2026-12-18T10:59:59Z'))), false);
  assert.equal(await claimPeriod('hourly-sweep', hourOf(at('2026-12-18T11:00:01Z'))), true);
});

test('two instances that need the same company lock run one after the other', async () => {
  fakeLeases();
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const order: string[] = [];
  let finishFirst = () => {};
  const first = whileLeased('topics:org', async () => {
    order.push('first starts');
    await new Promise<void>((resolve) => (finishFirst = resolve));
    order.push('first ends');
  });
  await flush();
  const second = whileLeased('topics:org', async () => {
    order.push('second runs');
  });
  await flush();
  mock.timers.tick(5_000);
  await flush();
  assert.deepEqual(order, ['first starts']);
  finishFirst();
  await first;
  mock.timers.tick(5_000);
  await second;
  assert.deepEqual(order, ['first starts', 'first ends', 'second runs']);
});

test('a running row is stuck only when its lease ran out, however long it has been running', () => {
  const now = at('2026-12-18T10:00:00Z');
  assert.equal(leaseExpired({ leaseUntil: at('2026-12-18T10:00:40Z'), updatedAt: at('2026-12-18T07:00:00Z') }, now), false);
  assert.equal(leaseExpired({ leaseUntil: at('2026-12-18T09:59:59Z'), updatedAt: at('2026-12-18T09:59:58Z') }, now), true);
  assert.equal(leaseExpired({ leaseUntil: new Date(0), updatedAt: now }, now), true);
  assert.equal(leaseExpired({ updatedAt: at('2026-12-18T09:59:00Z') }, now), false);
  assert.equal(leaseExpired({ updatedAt: at('2026-12-18T09:58:00Z') }, now), true);
  assert.equal(leaseExpired({}, now), false);
});

test('an hour key stays the same within an hour and changes on the hour', () => {
  assert.equal(hourOf(at('2026-12-18T10:00:00Z')), hourOf(at('2026-12-18T10:59:59.999Z')));
  assert.notEqual(hourOf(at('2026-12-18T10:59:59.999Z')), hourOf(at('2026-12-18T11:00:00Z')));
});

test('a topic hold names the company it was taken for', () => {
  assert.equal(organizationOfHold('topics-hold:66a1b2c3d4e5f60718293a4b:0f8e-11aa'), '66a1b2c3d4e5f60718293a4b');
});

test('station locks are pushed again only when another instance changed them', () => {
  const sent = new Map<string, number | null>([['ABC123', 2], ['XYZ789', null]]);
  assert.deepEqual(changedLocks(sent, [{ code: 'ABC123', lockedFromIndex: 2 }, { code: 'XYZ789' }]), []);
  assert.deepEqual(changedLocks(sent, [{ code: 'ABC123', lockedFromIndex: 3 }, { code: 'XYZ789', lockedFromIndex: 0 }]), [['ABC123', 3], ['XYZ789', 0]]);
  assert.deepEqual(changedLocks(sent, [{ code: 'ABC123', lockedFromIndex: null }]), [['ABC123', null]]);
});
