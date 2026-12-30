import { test } from 'node:test';
import assert from 'node:assert/strict';
import { characterAnswersFrom, characterAnswersToSave, isComplete, questionsToPick, readyAnswersFromGates } from './readyAnswers';

test('a station from before the option keeps answering with AI and lists nothing', () => {
  const old = { characterName: 'בני', knowledgeGates: [{ trigger: 'עדים', reveal: 'מרים' }] };
  assert.deepEqual(characterAnswersFrom(old), { answerMode: 'ai', readyAnswers: [] });
  assert.deepEqual(questionsToPick(old), []);
  assert.deepEqual(questionsToPick(undefined), []);
});

test('players pick only from questions that have an answer, each one once', () => {
  const readyAnswers = [
    { question: 'מי זה הנער?', answer: 'תום' },
    { question: 'יש עדים?', answer: ' ' },
    { question: '', answer: 'סוד' },
    { question: 'מי זה הנער?', answer: 'שוב' },
  ];
  assert.deepEqual(questionsToPick({ answerMode: 'ready', readyAnswers }), ['מי זה הנער?']);
  assert.deepEqual(questionsToPick({ answerMode: 'ai', readyAnswers }), []);
  assert.deepEqual(readyAnswers.map(isComplete), [true, false, false, true]);
});

test('saving trims, drops empty rows, and loads back the same', () => {
  const saved = characterAnswersToSave({
    answerMode: 'ready',
    readyAnswers: [{ question: ' מי זה? ', answer: ' תום ' }, { question: ' ', answer: '' }],
  });
  assert.deepEqual(saved, { answerMode: 'ready', readyAnswers: [{ question: 'מי זה?', answer: 'תום' }] });
  assert.deepEqual(characterAnswersFrom({ ...saved }), saved);
});

test('a recording stays with its answer, and one without an answer still blocks the save', () => {
  const saved = characterAnswersToSave({
    answerMode: 'ready',
    readyAnswers: [
      { question: 'מי זה?', answer: 'תום', audioUrl: ' https://cdn/1.mp3 ' },
      { question: 'יש עדים?', answer: 'מרים', audioUrl: '' },
      { question: '', answer: '', audioUrl: 'https://cdn/3.mp3' },
    ],
  });
  assert.deepEqual(saved.readyAnswers, [
    { question: 'מי זה?', answer: 'תום', audioUrl: 'https://cdn/1.mp3' },
    { question: 'יש עדים?', answer: 'מרים' },
    { question: '', answer: '', audioUrl: 'https://cdn/3.mp3' },
  ]);
  assert.deepEqual(characterAnswersFrom({ ...saved }), saved);
  assert.deepEqual(saved.readyAnswers.map(isComplete), [true, true, false]);
});

test('knowledge gates become questions, worded as in the description when it has them', () => {
  const gates = [
    { trigger: 'תיק 47 / מה קרה ב-2009', reveal: 'א' },
    { trigger: 'הנער / תום לוי', reveal: 'ב' },
    { trigger: 'עדים', reveal: 'ג' },
    { trigger: 'למה כיבו את החשמל', reveal: 'ד' },
    { trigger: 'שחר / ויקטור שחר', reveal: 'ה' },
    { trigger: 'מי פרץ לארכיון הלילה', reveal: 'ו' },
    { trigger: 'הקלסר / מה יש בקלסר', reveal: 'ז' },
    { trigger: 'מתי היה בתחנה בפעם האחרונה / הלילה האחרון', reveal: 'ח' },
    { trigger: 'חתימה / איך מזהים משהו שלו', reveal: 'ט' },
    { trigger: 'בלי תשובה', reveal: ' ' },
  ];
  const description = 'כתבו לו שאלות. לא יודעים מה לשאול? נסו: • מה יש בתיק 47? • מי זה הנער? • יש עדים? • למה כיבו את החשמל? '
    + '• מי זה שחר? • מה יש בקלסר? • מתי היית בתחנה בפעם האחרונה? שני פרטים שכדאי לזכור.';
  assert.deepEqual(readyAnswersFromGates(gates, description).map(({ question, answer }) => `${answer} ${question}`), [
    'א מה יש בתיק 47?', 'ב מי זה הנער?', 'ג יש עדים?', 'ד למה כיבו את החשמל?', 'ה מי זה שחר?', 'ו מי פרץ לארכיון הלילה?',
    'ז מה יש בקלסר?', 'ח מתי היית בתחנה בפעם האחרונה?', 'ט איך מזהים משהו שלו?',
  ]);
  assert.deepEqual(readyAnswersFromGates([], description), []);
});
