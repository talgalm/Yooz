import test from 'node:test';
import assert from 'node:assert/strict';
import { roundTitleScale } from './roundTitle';

test('a regular round title keeps its full size', () => {
  assert.equal(roundTitleScale('סדרו את האירועים לפי סדר התרחשותם'), 1);
  assert.equal(roundTitleScale(''), 1);
});

test('a longer title gets smaller letters, down to a readable floor', () => {
  const long = roundTitleScale('א'.repeat(100));
  assert.ok(long < 1 && long > 0.7);
  assert.equal(roundTitleScale('א'.repeat(218)), 0.66);
});
