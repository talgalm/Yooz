import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withoutHelp } from './testItems';

test('a test serves no hints, no solution hint and no trivia helpers', () => {
  const trivia = withoutHelp({
    type: 'game',
    settings: {
      hint: { text: 'look left' },
      includeHelpers: true,
      questions: [{ text: 'Q1', hint: 'it is B', answers: [{ text: 'A' }] }, 'odd'],
    },
  });
  assert.deepEqual(trivia, {
    type: 'game',
    settings: { includeHelpers: false, questions: [{ text: 'Q1', answers: [{ text: 'A' }] }, 'odd'] },
  });

  const enteringText = withoutHelp({ type: 'station', settings: { answer: 'x', hint: { enabled: true, text: 't' }, solutionHint: { enabled: true } } });
  assert.deepEqual(enteringText.settings, { answer: 'x', includeHelpers: false });

  const bare = { type: 'station' };
  assert.equal(withoutHelp(bare), bare);
});
