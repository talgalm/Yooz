import test from 'node:test';
import assert from 'node:assert/strict';
import { participantPuzzleSettings } from './jigsawSettings';

test('only active questions needed by the player leave the editor, with original positions for reports', () => {
  const answers = [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: false }];
  const questions = Array.from({ length: 12 }, (_, i) => ({
    text: i === 1 ? ' ' : String(i), enabled: i !== 2,
    answers: i === 3 ? [answers[0], answers[0]] : i === 6 ? [answers[0]] : answers,
  }));
  const settings = { puzzleVariant: 'jigsaw', gridCols: 3, gridRows: 2, mode: 'trivia', questions };
  const payload = participantPuzzleSettings('puzzle', settings);
  assert.deepEqual(payload.questions, [0, 4, 5, 7, 8, 9].map(bankIndex => ({ ...questions[bankIndex], bankIndex })));
  assert.deepEqual(participantPuzzleSettings('puzzle', { ...settings, mode: 'puzzle' }).questions, []);
  assert.equal(questions.length, 12);
  const classic = { questions };
  assert.equal(participantPuzzleSettings('puzzle', classic), classic);
  assert.equal(participantPuzzleSettings('trivia', settings), settings);
});

test('jigsaw banks follow the exact piece count even if the last row is shorter', () => {
  const answers = [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: false }];
  const questions = Array(18).fill({ text: 'Question', answers });
  const lengths = (pieceCount: number) => {
    const settings = { puzzleVariant: 'jigsaw', gridCols: 4, gridRows: 4, questions, pieceCount };
    return (participantPuzzleSettings('puzzle', settings).questions as unknown[]).length;
  };
  for (let count = 1; count <= 16; count++) assert.equal(lengths(count), count);
  for (const count of [0, 17, 3.5]) assert.equal(lengths(count), 9);
});
