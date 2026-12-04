import test from 'node:test';
import assert from 'node:assert/strict';
import { toggleCapped, triviaQuestionMax } from './triviaScoring';

const twoRight = [{ isCorrect: true }, { isCorrect: true }, { isCorrect: false }, { isCorrect: false }];

test('a single-choice question can only ever pay for one right answer, so its max counts one', () => {
  assert.equal(triviaQuestionMax(twoRight, false, 10), 10);
  assert.equal(triviaQuestionMax(twoRight, true, 10), 20);
  assert.equal(triviaQuestionMax([{ isCorrect: false }], false, 10), 0);
});

test('in multi-choice you can pick only as many answers as there are right ones, so picking everything does not win', () => {
  let picked = new Set<number>();
  for (const i of [0, 1, 2, 3]) picked = toggleCapped(picked, i, 2);
  assert.deepEqual([...picked], [2, 3]);
});

test('picking past the limit swaps out the earliest pick, and tapping a pick again removes it', () => {
  let picked = toggleCapped(new Set([0, 1]), 2, 2);
  assert.deepEqual([...picked], [1, 2]);
  picked = toggleCapped(picked, 1, 2);
  assert.deepEqual([...picked], [2]);
});
