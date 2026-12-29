import test from 'node:test';
import assert from 'node:assert/strict';
import { answerWords, letterBoxWidth, widestRow } from './riddleBoxes';

test('extra spaces in a saved answer do not add empty words', () => {
  assert.deepEqual(answerWords('ניהול      זמן '), ['ניהול', 'זמן']);
});

test('a short answer of two words is sized to share one row', () => {
  assert.deepEqual(widestRow([5, 3]), { letters: 8, gaps: 40 });
});

test('a long answer is sized by its longest word, one word in a row', () => {
  assert.deepEqual(widestRow([6, 10, 4]), { letters: 10, gaps: 45 });
});

test('eight letters fit the station on a regular phone', () => {
  const { letters, gaps } = widestRow([5, 3]);
  assert.ok((317 - gaps - 1) / letters > 30);
  assert.equal(letterBoxWidth([5, 3]), 'min(38px, calc((100cqw - 41px) / 8))');
});

test('a riddle with no answer yet still has a valid width', () => {
  assert.equal(widestRow([]).letters, 1);
});
