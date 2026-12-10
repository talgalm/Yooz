import { test } from 'node:test';
import assert from 'node:assert/strict';
import { averageReadiness, readinessOf, scoreHistogram } from './readiness';

test('the histogram puts every tested worker in a band of ten, and counts the chosen group inside it', () => {
  const buckets = scoreHistogram([
    { level: 0, focus: false },
    { level: 59, focus: true },
    { level: 55, focus: false },
    { level: 100, focus: true },
    { level: null, focus: true },
  ]);
  assert.equal(buckets.length, 10);
  assert.deepEqual(buckets[0], { from: 0, to: 9, workers: 1, focus: 0 });
  assert.deepEqual(buckets[5], { from: 50, to: 59, workers: 2, focus: 1 });
  assert.deepEqual(buckets[9], { from: 90, to: 100, workers: 1, focus: 1 });
  assert.equal(buckets.reduce((sum, b) => sum + b.workers, 0), 4);
});

test('readiness counts the weeks sent to the worker since they joined, plus older ones they finished anyway', () => {
  const joinedAt = new Date('2026-12-01');
  const published = [
    { activityId: 'old', audience: '', at: new Date('2026-11-20') },
    { activityId: 'oldDone', audience: '', at: new Date('2026-11-21') },
    { activityId: 'all', audience: '', at: new Date('2026-12-02') },
    { activityId: 'mine', audience: 'dept:a', at: new Date('2026-12-03') },
    { activityId: 'other', audience: 'dept:b', at: new Date('2026-12-04') },
  ];
  const readiness = readinessOf(published, { audiences: ['', 'site:x', 'dept:a'], joinedAt }, new Set(['oldDone', 'mine']));
  assert.deepEqual(readiness, { done: 2, assigned: 3, percent: 67 });
  assert.deepEqual(readinessOf(published, { audiences: ['dept:c'], joinedAt }, new Set()), { done: 0, assigned: 0, percent: null });
});

test('the average readiness skips workers who were not sent anything yet', () => {
  assert.equal(averageReadiness([{ done: 1, assigned: 2, percent: 50 }, { done: 0, assigned: 0, percent: null }, { done: 2, assigned: 2, percent: 100 }]), 75);
  assert.equal(averageReadiness([]), null);
});
