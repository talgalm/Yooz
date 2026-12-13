import test from 'node:test';
import assert from 'node:assert/strict';
import { participantPuzzleSettings } from './jigsawSettings';

test('only active questions needed by the player leave the editor, with original positions for reports', () => {
  const questions = Array.from({ length: 12 }, (_, i) => ({ text: String(i), enabled: i !== 2 }));
  const settings = { puzzleVariant: 'jigsaw', gridCols: 3, gridRows: 2, mode: 'trivia', questions };
  const payload = participantPuzzleSettings('puzzle', settings);
  assert.deepEqual(payload.questions, [0, 1, 3, 4, 5, 6].map(bankIndex => ({ ...questions[bankIndex], bankIndex })));
  assert.deepEqual(participantPuzzleSettings('puzzle', { ...settings, mode: 'puzzle' }).questions, []);
  assert.equal(questions.length, 12);
  const classic = { questions };
  assert.equal(participantPuzzleSettings('puzzle', classic), classic);
  assert.equal(participantPuzzleSettings('trivia', settings), settings);
});
