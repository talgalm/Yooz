import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weeklyGradeOf } from './weeklyRunner';

const answers = (...correct: boolean[]) => correct.map((isCorrect, questionIndex) => ({ questionIndex, isCorrect }));

test('the weekly grade is the share of correct answers out of 100, whatever the games give in points', () => {
  assert.equal(weeklyGradeOf([{ itemIndex: 0, itemId: 'a', score: 40, questionAnswers: answers(true, true, true, true) }]), 100);
  assert.equal(weeklyGradeOf([{ itemIndex: 0, itemId: 'a', questionAnswers: answers(true, false, true) }, { itemIndex: 1, itemId: 'b', score: 200 }]), 66);
});

test('a replayed station keeps its first answers, and a week without answered questions has no grade', () => {
  const first = { itemIndex: 0, itemId: 'a', questionAnswers: answers(false, true) };
  const replay = { itemIndex: 0, itemId: 'a', questionAnswers: answers(true, true) };
  assert.equal(weeklyGradeOf([first, replay]), 50);
  assert.equal(weeklyGradeOf([{ itemIndex: 0, itemId: 'order', score: 100 }]), undefined);
  assert.equal(weeklyGradeOf(undefined), undefined);
});
