import test from 'node:test';
import assert from 'node:assert/strict';
import { puzzleMaxScore, puzzleRules, puzzleScore } from './puzzleScoring';

test('an admin who sets the speed bonus to 0 gets no bonus, and the max leaves it out', () => {
  const rules = puzzleRules({ basePoints: 100, speedBonusMax: 0, timeLimitSeconds: 300 });
  assert.equal(puzzleScore(rules, 10), 100);
  assert.equal(puzzleMaxScore(rules), 100);
});

test('base points of 0 stay 0 instead of turning into 100', () => {
  const rules = puzzleRules({ basePoints: 0, speedBonusMax: 50, timeLimitSeconds: 100 });
  assert.equal(puzzleScore(rules, 50), 25);
  assert.equal(puzzleMaxScore(rules), 50);
});

test('the bonus shrinks evenly with time and is gone at the time target', () => {
  const rules = puzzleRules({ basePoints: 100, speedBonusMax: 50, timeLimitSeconds: 200 });
  assert.equal(puzzleScore(rules, 0), 150);
  assert.equal(puzzleScore(rules, 100), 125);
  assert.equal(puzzleScore(rules, 200), 100);
  assert.equal(puzzleScore(rules, 900), 100);
});

test('a puzzle saved without scoring, or without a time target, keeps the old defaults', () => {
  assert.deepEqual(puzzleRules(undefined), { basePoints: 100, speedBonusMax: 50, timeTargetSeconds: 300 });
  assert.equal(puzzleRules({ basePoints: 80, speedBonusMax: 20, timeLimitSeconds: 0 }).timeTargetSeconds, 300);
});
