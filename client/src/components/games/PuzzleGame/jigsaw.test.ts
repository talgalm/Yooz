import test from 'node:test';
import assert from 'node:assert/strict';
import { illustrationPrefix, jigsawConfig, jigsawGrid, jigsawResult, validJigsawQuestion } from './jigsaw';

const question = {
  text: 'Capital of France?',
  answers: [{ text: 'Rome', isCorrect: false }, { text: 'Paris', isCorrect: true }],
  timeLimitSeconds: 0,
};

test('the jigsaw editor requires a single, unambiguous correct answer', () => {
  assert.ok(validJigsawQuestion(question));
  assert.equal(validJigsawQuestion({ ...question, answers: question.answers.map(a => ({ ...a, isCorrect: true })) }), false);
  assert.equal(validJigsawQuestion({ ...question, answers: question.answers.map(a => ({ ...a, text: 'Rome' })) }), false);
});

test('free play skips the bank, supports all layouts and respects a zero bonus', () => {
  const layouts = [6, 9, 12].map(size => jigsawGrid(size));
  assert.deepEqual(layouts.map(grid => [grid.gridCols, grid.gridRows]), [[3, 2], [3, 3], [4, 3]]);
  for (let count = 1; count <= 16; count++) {
    const grid = jigsawGrid(count);
    const config = jigsawConfig('Puzzle', { ...grid, mode: 'puzzle', questions: [question], scoring: { speedBonusMax: 0 } });
    assert.equal(config.pieceCount, count);
    assert.deepEqual(config.questions, []);
    assert.deepEqual(jigsawResult(config, { durationMs: 3400, attempts: [], score: 12345 }), {
      durationMs: 3400, score: 100, maxPossibleScore: 100, hintUsed: false,
    });
  }
});

test('the embedded engine retries a miss and a timeout, awards only correct answers and reports original indices', async () => {
  const engine = await import(new URL('../../../../public/assets/games/jigsaw/game.mjs', import.meta.url).href);
  const config = jigsawConfig('Harbor', {
    gridCols: 3, gridRows: 2, retryGap: 0, shuffleAnswers: false,
    questions: [{ ...question, enabled: false }, { ...question, media: illustrationPrefix + '4' }, { ...question, bankIndex: 8 }],
  });
  assert.equal(config.questions[0].illustration, 4);
  assert.equal(config.questions[0].timeLimitSeconds, 0);
  const play = engine.createGame(config);
  const answer = (choice: number | null) => {
    play.questionStarted = Date.now();
    engine.answerQuestion(play, choice);
    engine.advanceQuestion(play);
  };
  answer(0);
  assert.equal(play.earned.length, 0);
  assert.equal(play.queue[0].index, 8);
  answer(null);
  assert.equal(play.queue[0].index, 1);
  assert.equal(jigsawResult(config, { durationMs: 2, attempts: play.attempts }), null);
  for (let i = 0; i < 6; i++) answer(1);
  assert.equal(play.earned.length, 6);
  for (const piece of play.earned) engine.placePiece(play, piece, piece);
  const { result } = engine.scoreGame(play, play.started + 150000);
  const reported = jigsawResult(config, { durationMs: result.durationMs, attempts: play.attempts });
  assert.equal(reported?.score, 125);
  assert.equal(reported?.score, result.score);
  assert.equal(reported?.maxPossibleScore, 150);
  assert.deepEqual(reported?.questionAnswers?.map(a => a.questionIndex), [1, 8, 1, 8, 1, 8, 1, 8]);
  assert.deepEqual(reported?.questionAnswers?.[1].selectedAnswers, []);
  assert.equal(reported?.questionAnswers?.reduce((sum, a) => sum + a.pointsEarned, 0), 100);
});

test('photos are cropped around the center without changing the aspect ratio', async () => {
  const { drawPhoto } = await import(new URL('../../../../public/assets/games/jigsaw/jigsaw.mjs', import.meta.url).href);
  const crop = (naturalWidth: number, naturalHeight: number) => {
    let args: number[] = [];
    drawPhoto({ drawImage: (_photo: unknown, ...values: number[]) => { args = values; } }, { naturalWidth, naturalHeight });
    return args;
  };
  assert.deepEqual(crop(900, 1600), [0, 462.5, 900, 675, 0, 0, 1200, 900]);
  assert.deepEqual(crop(1920, 1080), [240, 0, 1440, 1080, 0, 0, 1200, 900]);
  assert.deepEqual(crop(1200, 900), [0, 0, 1200, 900, 0, 0, 1200, 900]);
});

test('bad records do not use up preview slots or change reporting indices', () => {
  const bank = [null, { text: 'Empty' }, { ...question, answers: [question.answers[0]] }, ...Array(7).fill(question)];
  const config = jigsawConfig('Test', { gridCols: 3, gridRows: 2, questions: bank });
  assert.deepEqual(config.questions.map(q => q.index), [3, 4, 5, 6, 7, 8]);
});

test('explicit counts survive uneven rows, malformed counts fall back, and branding is optional', () => {
  const settings = { ...jigsawGrid(13), questions: Array(16).fill(question) };
  const generic = jigsawConfig('Trip', settings);
  assert.equal(generic.questions.length, 13);
  assert.equal(generic.caseTheme, false);
  assert.equal(generic.showCaption, true);
  const themed = jigsawConfig('Trip', { ...settings, jigsawTheme: 'case47', showCaption: false });
  assert.equal(themed.caseTheme, true);
  assert.equal(themed.showCaption, false);
  for (const count of [0, -1, 2.5, 17, NaN]) assert.equal(jigsawGrid(count).pieceCount, 9);
});
