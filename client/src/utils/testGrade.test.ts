import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tallyAnswers, testResultOf } from './testGrade';

test('a game counts each question once, by its first answer', () => {
  assert.deepEqual(tallyAnswers([
    { questionIndex: 0, isCorrect: false },
    { questionIndex: 0, isCorrect: true },
    { questionIndex: 1, isCorrect: true },
  ]), { correct: 1, answered: 2 });
  assert.deepEqual(tallyAnswers([{ isCorrect: true }, { isCorrect: false }]), { correct: 1, answered: 2 });
  assert.equal(tallyAnswers([]), undefined);
  assert.equal(tallyAnswers(undefined), undefined);
});

test('the grade is correct answers out of 100 across the whole test', () => {
  assert.deepEqual(testResultOf([{ correct: 3, answered: 4 }, undefined, { correct: 1, answered: 1 }]), { correct: 4, answered: 5, grade: 80 });
  assert.equal(testResultOf([undefined]), null);
});

test('the grade rounds down, so it never shows a pass the server would not give', () => {
  assert.equal(testResultOf([{ correct: 139, answered: 200 }])?.grade, 69);
  assert.equal(testResultOf([{ correct: 2, answered: 3 }])?.grade, 66);
});
