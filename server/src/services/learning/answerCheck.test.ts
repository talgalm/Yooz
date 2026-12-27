import test from 'node:test';
import assert from 'node:assert/strict';
import { answerMismatches, checkItemsOf } from './answerCheck';

test('the answer check reads the marked answer of every question kind', () => {
  const trivia = checkItemsOf('trivia', { questions: [{ text: 'מה עושים?', answers: ['א', 'ב', 'ג', 'ד'], correctIndex: 2 }] });
  assert.deepEqual(trivia, [{ text: 'מה עושים?', options: ['א', 'ב', 'ג', 'ד'], key: 3 }]);

  const statements = checkItemsOf('trueFalse', { statements: [{ text: 'מותר', isTrue: true }, { text: 'אסור', isTrue: false }] });
  assert.deepEqual(statements.map((s) => s.key), [1, 2]);
  assert.equal(statements[0].options, null);

  const balls = checkItemsOf('ballGame', { questions: [0, 1, 2, 3].map((i) => ({ text: `q${i}`, correct: 'נכון', wrong: ['א', 'ב', 'ג'] })) });
  balls.forEach((item) => assert.equal(item.options?.[item.key - 1], 'נכון'));
  assert.deepEqual(balls.map((item) => item.key), [1, 4, 3, 2]);

  assert.deepEqual(checkItemsOf('riddle', { clue: 'x', answer: 'y' }), []);
});

test('the answer check flags items a reader of the lesson answers differently', () => {
  const items = checkItemsOf('trueFalse', { statements: [{ text: 'a', isTrue: true }, { text: 'b', isTrue: false }, { text: 'c', isTrue: true }] });
  const mismatches = answerMismatches(items, [[1], [1], [0]]);
  assert.deepEqual(mismatches.map((m) => m.item), [1, 2]);
  assert.match(mismatches[0].problem, /^item 2: .* picks true, while only false is marked right/);
  assert.match(mismatches[1].problem, /^item 3: .* cannot tell the answer/);
  assert.deepEqual(answerMismatches(items, [[1], [2], [1]]), []);
  assert.equal(answerMismatches(items, [1, [], ['x']]).length, 3);
});

test('a question with a second right answer is flagged even when the marked one is right', () => {
  const items = checkItemsOf('trivia', { questions: [{ text: 'מתי נועלים?', answers: ['לפני טיפול', 'בסוף היום', 'לפני כל תיקון', 'אף פעם'], correctIndex: 0 }] });
  const [mismatch] = answerMismatches(items, [[1, 3]]);
  assert.match(mismatch.problem, /picks answer 1 \("לפני טיפול"\) and also answer 3 \("לפני כל תיקון"\), while only answer 1/);
  assert.deepEqual(answerMismatches(items, [[1, 1]]), []);
});
