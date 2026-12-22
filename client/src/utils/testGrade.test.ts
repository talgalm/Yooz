import { test } from 'node:test';
import assert from 'node:assert/strict';
import { failedNextStep, talliesByScoreRow, tallyAnswers, testResultOf } from './testGrade';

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

test('the grade rounds down like the worker area, so the end screen and the home show the same number and a fail never shows the pass mark', () => {
  assert.equal(testResultOf([{ correct: 139, answered: 200 }])?.grade, 69);
  assert.equal(testResultOf([{ correct: 2, answered: 3 }])?.grade, 66);
  assert.equal(testResultOf([{ correct: 1, answered: 3 }])?.grade, 33);
  assert.equal(testResultOf([{ correct: 5, answered: 11 }])?.grade, 45);
});

test('after a refresh, a text station before a game does not move the grade', () => {
  const rows = [{ gameName: 'quiz' }, { gameName: 'sort' }, { gameName: 'Hint Penalty' }];
  const items = [
    { itemName: 'intro', questionAnswers: undefined },
    { itemName: 'quiz', questionAnswers: [{ isCorrect: true }, { isCorrect: false }, { isCorrect: true }] },
    { itemName: 'sort', questionAnswers: [{ isCorrect: false }] },
  ];
  const tallies = talliesByScoreRow(rows, items);
  assert.deepEqual(tallies, [{ correct: 2, answered: 3 }, { correct: 0, answered: 1 }, undefined]);
  assert.equal(testResultOf(tallies)?.grade, 50);
});

test('two games with the same name keep their own answers', () => {
  const items = [
    { itemName: 'quiz', questionAnswers: [{ isCorrect: true }] },
    { itemName: 'quiz', questionAnswers: [{ isCorrect: false }, { isCorrect: false }] },
  ];
  assert.deepEqual(talliesByScoreRow([{ gameName: 'quiz' }, { gameName: 'quiz' }], items), [{ correct: 1, answered: 1 }, { correct: 0, answered: 2 }]);
});

test('the finish screen says what comes next only below the pass mark, judged like the server', () => {
  const followUp = { passMark: 80, next: 'lesson' as const };
  assert.equal(failedNextStep({ correct: 7, answered: 10, grade: 70 }, followUp), 'lesson');
  assert.equal(failedNextStep({ correct: 8, answered: 10, grade: 80 }, followUp), null);
  assert.equal(failedNextStep({ correct: 4, answered: 6, grade: 66 }, { passMark: 67, next: 'none' }), 'none');
  assert.equal(failedNextStep({ correct: 2, answered: 3, grade: 66 }, { passMark: 66, next: 'new_lesson' }), null);
  assert.equal(failedNextStep({ correct: 1, answered: 10, grade: 10 }, undefined), null);
  assert.equal(failedNextStep(null, followUp), null);
});
