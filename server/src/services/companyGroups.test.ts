import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { summarizeGroups } from './companyGroups';

const site = new Types.ObjectId();
const electric = new Types.ObjectId();
const plumbing = new Types.ObjectId();
const elsewhere = new Types.ObjectId();
const other = new Types.ObjectId();
const now = new Date('2026-12-08T10:00:00Z');
const sunday = new Date('2026-12-13T08:00:00Z');

test('a group counts its workers; a department counts the files and topics assigned to it, the general unit the union of its departments', () => {
  const { groups, unplaced } = summarizeGroups({
    sites: [{ _id: site, departments: [{ _id: electric, name: 'חשמל' }, { _id: plumbing, name: 'אינסטלציה' }] }, { _id: other, departments: [] }],
    workers: [{ siteId: site, departmentId: electric }, { siteId: site }, { siteId: other }, {}],
    documents: [{ topics: ['a', 'b'], departmentTopics: [{ departmentId: electric, topic: 'a' }, { departmentId: electric, topic: 'b' }], status: 'ready' }, { topics: ['c', 'd'], departmentTopics: [{ departmentId: electric, topic: 'c' }, { departmentId: plumbing, topic: 'c' }, { departmentId: plumbing, topic: 'gone' }], status: 'ready' }, { topics: ['e'], departmentTopics: [{ departmentId: plumbing, topic: 'e' }], status: 'processing' }, { topics: ['f'], departmentTopics: [{ departmentId: elsewhere, topic: 'f' }], status: 'ready' }, { status: 'ready' }],
    weeks: [],
    readiness: [
      { siteId: site, readiness: { done: 1, assigned: 1, percent: 100 }, summary: { level: 90 } },
      { siteId: site, readiness: { done: 1, assigned: 2, percent: 50 }, summary: { level: 71 } },
      { siteId: site, readiness: { done: 0, assigned: 0, percent: null }, summary: { level: null } },
      { siteId: other, readiness: { done: 0, assigned: 1, percent: 0 }, summary: { level: null } },
    ],
    slots: { [`dept:${electric}`]: [sunday] },
    now,
  });
  assert.equal(unplaced, 1);
  assert.deepEqual(groups[0], { _id: String(site), workers: 2, units: { [String(site)]: { workers: 2, documents: 3, topics: 3, nextAt: null }, [String(electric)]: { workers: 1, documents: 2, topics: 3, nextAt: sunday }, [String(plumbing)]: { workers: 0, documents: 2, topics: 1, nextAt: null } }, documents: 3, readiness: 75, knowledge: 81, nextAt: sunday });
  assert.equal(groups[1].workers, 1);
  assert.equal(groups[1].readiness, 0);
  assert.equal(groups[1].knowledge, null);
});

test('a site has no schedule of its own: its files never make a next activity', () => {
  const { groups } = summarizeGroups({ sites: [{ _id: other, departments: [] }], workers: [], documents: [{ status: 'ready' }], weeks: [], readiness: [], slots: {}, now });
  assert.equal(groups[0].nextAt, null);
  assert.equal(groups[0].readiness, null);
});

test('a department with no topics of its own gets no weekly activity until it has some', () => {
  const sites = [{ _id: site, departments: [{ _id: electric, name: 'חשמל' }] }];
  const slots = { [`dept:${electric}`]: [sunday] };
  const without = summarizeGroups({ sites, workers: [], documents: [{ departmentTopics: [{ departmentId: plumbing }], status: 'ready' }], weeks: [], readiness: [], slots, now });
  assert.equal(without.groups[0].units[String(electric)].nextAt, null);
  const withTopics = summarizeGroups({ sites, workers: [], documents: [{ departmentTopics: [{ departmentId: electric }], status: 'ready' }], weeks: [], readiness: [], slots, now });
  assert.equal(withTopics.groups[0].units[String(electric)].nextAt?.getTime(), sunday.getTime());
});
