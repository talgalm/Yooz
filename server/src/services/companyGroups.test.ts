import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { summarizeGroups } from './companyGroups';

const site = new Types.ObjectId();
const electric = new Types.ObjectId();
const other = new Types.ObjectId();
const now = new Date('2026-12-08T10:00:00Z');
const sunday = new Date('2026-12-13T08:00:00Z');

test('a group counts its workers and files; a department also counts the general files it was not hidden from', () => {
  const { groups, unplaced } = summarizeGroups({
    sites: [{ _id: site, departments: [{ _id: electric, name: 'חשמל' }] }, { _id: other, departments: [] }],
    workers: [{ siteId: site, departmentId: electric }, { siteId: site }, { siteId: other }, {}],
    documents: [{ audience: `site:${site}`, status: 'ready' }, { audience: `site:${site}`, hiddenIn: [`dept:${electric}`], status: 'ready' }, { audience: `dept:${electric}`, status: 'ready' }, { audience: `site:${other}`, status: 'ready' }, { audience: '', status: 'ready' }],
    weeks: [],
    readiness: [
      { siteId: site, readiness: { done: 1, assigned: 1, percent: 100 } },
      { siteId: site, readiness: { done: 1, assigned: 2, percent: 50 } },
      { siteId: other, readiness: { done: 0, assigned: 1, percent: 0 } },
    ],
    slots: { [`dept:${electric}`]: [sunday] },
    now,
  });
  assert.equal(unplaced, 1);
  assert.deepEqual(groups[0], { _id: String(site), workers: 2, units: { [String(site)]: { workers: 1, documents: 2, nextAt: null }, [String(electric)]: { workers: 1, documents: 2, nextAt: sunday } }, documents: 3, readiness: 75, nextAt: sunday });
  assert.equal(groups[1].workers, 1);
  assert.equal(groups[1].readiness, 0);
});

test('a site has no schedule of its own: its files never make a next activity', () => {
  const { groups } = summarizeGroups({ sites: [{ _id: other, departments: [] }], workers: [], documents: [{ audience: `site:${other}`, status: 'ready' }], weeks: [], readiness: [], slots: {}, now });
  assert.equal(groups[0].nextAt, null);
  assert.equal(groups[0].readiness, null);
});

test('a department with only general files still gets its weekly activity', () => {
  const { groups } = summarizeGroups({ sites: [{ _id: site, departments: [{ _id: electric, name: 'חשמל' }] }], workers: [], documents: [{ audience: `site:${site}`, status: 'ready' }], weeks: [], readiness: [], slots: { [`dept:${electric}`]: [sunday] }, now });
  assert.equal(groups[0].units[String(electric)].nextAt?.getTime(), sunday.getTime());
});
