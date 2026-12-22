import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstScoreHistogram } from './report';

test('the first-score histogram counts each worker once by the first test, and marks who went on to learn', () => {
  const buckets = firstScoreHistogram([
    { status: 'passed_first', firstScore: 92 },
    { status: 'lesson_sent', firstScore: 41.7 },
    { status: 'passed', firstScore: 45, kind: 'remedial', round: 2 },
    { status: 'passed_first', firstScore: 100 },
    { status: 'pending' },
    { status: 'passed', firstScore: 30, kind: 'refresh', round: 0 },
  ]);
  assert.equal(buckets.length, 10);
  assert.equal(buckets.reduce((sum, b) => sum + b.workers, 0), 4);
  assert.deepEqual(buckets[4], { from: 40, to: 49, workers: 2, focus: 2 });
  assert.deepEqual(buckets[9], { from: 90, to: 100, workers: 2, focus: 0 });
  assert.equal(buckets[3].workers, 0);
});

test('a test nobody finished yet gives ten empty bands', () => {
  const buckets = firstScoreHistogram([{ status: 'analyzing' }]);
  assert.equal(buckets.length, 10);
  assert.ok(buckets.every((b) => b.workers === 0 && b.focus === 0));
});
