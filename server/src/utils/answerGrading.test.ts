import test from 'node:test';
import assert from 'node:assert/strict';
import { claimsCredit, gradesOnServer, isModuleGame, regradedAnswers, withoutCredit } from './answerGrading';
import { collectAnswers } from '../services/learning/gaps';

const verdicts = (answers: unknown[]) => answers.map((a) => (a as { isCorrect: boolean }).isCorrect);

test('true/false answers are graded against the statement, whatever the browser claims', () => {
  const game = { type: 'trueFalse', settings: { statements: [{ text: 'a', isTrue: true }, { text: 'b', isTrue: false }] } };
  const answers = [
    { questionIndex: 0, selectedAnswers: [0], isCorrect: true },
    { questionIndex: 1, selectedAnswers: [0], isCorrect: false },
    { questionIndex: 1, selectedAnswers: [], isCorrect: true },
    { questionIndex: 7, selectedAnswers: [1], isCorrect: true },
  ];
  assert.deepEqual(verdicts(regradedAnswers(game, answers)), [false, true, false, false]);
});

test('a sorted item is right only when it went into its own bin', () => {
  const game = { type: 'trashSort', settings: { bins: [{ id: 'paper' }, { id: 'glass' }], items: [{ label: 'bottle', correctBinId: 'glass' }] } };
  const answers = [
    { questionIndex: 0, selectedAnswers: [1], isCorrect: false },
    { questionIndex: 0, selectedAnswers: [0], isCorrect: true },
    { questionIndex: 0, selectedAnswers: [-1], isCorrect: true },
  ];
  assert.deepEqual(verdicts(regradedAnswers(game, answers)), [true, false, false]);
});

test('trivia is graded by the answers as authored when the browser sends them', () => {
  const game = { type: 'trivia', settings: { questions: [{ text: 'q', answers: [{ text: 'x' }, { text: 'y', isCorrect: true }, { text: 'z', isCorrect: true }] }] } };
  const answers = [
    { questionIndex: 0, selectedInAuthoredOrder: [2, 1], selectedAnswers: [0, 1], isCorrect: false },
    { questionIndex: 0, selectedInAuthoredOrder: [1], selectedAnswers: [0], isCorrect: true },
    { questionIndex: 0, selectedInAuthoredOrder: [1, 2, 9], selectedAnswers: [0], isCorrect: true },
  ];
  assert.deepEqual(verdicts(regradedAnswers(game, answers)), [true, false, false]);
});

test('unshuffled trivia is graded by the selected positions', () => {
  const game = { type: 'trivia', settings: { shuffleAnswers: false, questions: [{ answers: [{ isCorrect: true }, {}] }] } };
  assert.deepEqual(verdicts(regradedAnswers(game, [{ questionIndex: 0, selectedAnswers: [1], isCorrect: true }, { questionIndex: 0, selectedAnswers: [0], isCorrect: false }])), [false, true]);
});

test('shuffled trivia from an older page only keeps a right answer that is consistent', () => {
  const game = { type: 'trivia', settings: { questions: [{ answers: [{ isCorrect: true }, {}, {}] }] } };
  const answers = [
    { questionIndex: 0, selectedAnswers: [2], correctAnswers: [2], isCorrect: true },
    { questionIndex: 0, selectedAnswers: [1], correctAnswers: [2], isCorrect: true },
    { questionIndex: 0, selectedAnswers: [2], correctAnswers: [0, 2], isCorrect: true },
    { questionIndex: 0, selectedAnswers: [2], correctAnswers: [2], isCorrect: false },
  ];
  assert.deepEqual(verdicts(regradedAnswers(game, answers)), [true, false, false, false]);
});

test('a jigsaw answer is graded by the bank question it came from', () => {
  const game = {
    type: 'puzzle',
    settings: { puzzleVariant: 'jigsaw', questions: [{ text: 'q0', answers: [{ text: 'a', isCorrect: true }, { text: 'b' }] }, { text: 'q1', answers: [{ text: '' }, { text: 'c' }, { text: 'd', isCorrect: true }] }] },
  };
  const answers = [
    { questionIndex: 1, selectedAnswers: [1], isCorrect: false },
    { questionIndex: 0, selectedAnswers: [1], isCorrect: true },
  ];
  assert.deepEqual(verdicts(regradedAnswers(game, answers)), [true, false]);
});

test('answers the server cannot check are kept, answers for an unknown game are not trusted', () => {
  const answers = [{ questionIndex: 0, isCorrect: true }];
  assert.deepEqual(regradedAnswers({ type: 'ballGame', settings: {} }, answers), answers);
  assert.deepEqual(verdicts(regradedAnswers(null, answers)), [false]);
});

test('only company and learning activities are graded on the server', () => {
  assert.equal(gradesOnServer({ organizationId: 'org' }), true);
  assert.equal(gradesOnServer({ learning: { enabled: true } }), true);
  assert.equal(gradesOnServer({ learningRetestOf: 'proc' }), true);
  assert.equal(gradesOnServer({ learning: { enabled: false } }), false);
  assert.equal(gradesOnServer(null), false);
});

test('a result counts only for a game that is in the activity', () => {
  const items = [{ type: 'game', ref: 'g1' }, { type: 'station', ref: 's1' }];
  assert.equal(isModuleGame(items, 'g1'), true);
  assert.equal(isModuleGame(items, 's1'), false);
  assert.equal(isModuleGame(items, 'g9'), false);
  assert.equal(isModuleGame(items, undefined), false);
});

test('the check question of a character lesson never reaches the grade, whatever the browser sends', () => {
  const sent = { itemIndex: 0, itemId: 'lesson', score: 50, maxPossibleScore: 100, durationMs: 9, questionAnswers: [{ questionIndex: 0, question: 'q', selectedAnswers: [1], isCorrect: false }] };
  assert.equal(claimsCredit(sent), true);
  assert.deepEqual(withoutCredit(sent), { itemIndex: 0, itemId: 'lesson', score: 0, maxPossibleScore: 0, durationMs: 9 });
  assert.equal(collectAnswers([withoutCredit(sent)], new Map()).length, 0);
  assert.equal(collectAnswers([sent], new Map()).length, 1);
  for (const plain of [{}, { score: 0, maxPossibleScore: 0 }, { questionAnswers: [] }]) assert.equal(claimsCredit(plain), false);
});
