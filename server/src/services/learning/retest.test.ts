import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanContent } from '../aiAgent/stationFormats';
import { matchTopic, retestStationProblems, sequenceEvidence, topicKey, weakTopicQuestions, withTopicNames } from './content';
import { correctItemsOf, scoredItemAnswers, scoreOf, topicScores, type GameForGrading } from './gaps';
import { aiFailureOutcome, aiRetryDelayMs, gradedRetestItems, linkExpired, overCostCap, retestAnswers } from './processRunner';
import { retestDocsOf } from './retestStations';
import type { RetestStation } from './types';

const EN_DASH = '–';
const EM_DASH = '—';
const FIRE = `סוגי שריפות ${EN_DASH} A, B ו-C`;

test('a topic with an en dash, an em dash or other quotes still matches after the text is cleaned', () => {
  const cleaned = cleanContent({ topic: FIRE }).topic;
  assert.notEqual(cleaned, FIRE);
  assert.equal(matchTopic([FIRE, 'עבודה בגובה'], cleaned), FIRE);
  assert.equal(topicKey(`Hot work${EM_DASH}permits`), topicKey('Hot work - permits'));
  assert.equal(topicKey('כיבוי ״מים״'), topicKey('כיבוי "מים"'));
  assert.equal(topicKey(`Range 1${EN_DASH}3`), topicKey(cleanContent(`Range 1${EN_DASH}3`)));
  const misspelled = 'זיהוי נסיונות התחזות';
  assert.equal(matchTopic([FIRE, misspelled], cleanContent(misspelled)), misspelled);
  assert.equal(matchTopic([FIRE], 'נושא אחר'), undefined);
  assert.equal(matchTopic([FIRE], ''), undefined);
});

test('a retest item on a dashed topic passes the check and keeps the exact topic name', () => {
  const question = { text: 'איזה מטף מתאים לשריפת שמן?', answers: ['מים', 'קצף', 'חול', 'אוויר'], correctIndex: 1, explanation: 'קצף חונק את האש.', topic: FIRE, sourceIds: ['D1'] };
  const content = cleanContent({ questions: [question, { ...question, text: 'מה מסווג שריפת עץ?' }, { ...question, text: 'באיזו קבוצה נמצא חשמל?' }] });
  assert.deepEqual(retestStationProblems('trivia', content, 3, [FIRE], new Set(['D1']), []), []);
  const named = withTopicNames('trivia', content, [FIRE]);
  assert.deepEqual((named.questions as { topic: string }[]).map((q) => q.topic), [FIRE, FIRE, FIRE]);
  assert.equal(withTopicNames('riddle', cleanContent({ clue: 'x', topic: FIRE }), [FIRE]).topic, FIRE);
});

test('a sequence station only sees the weak topics: the lesson and the questions on those topics', () => {
  const originals = [
    { text: 'מה מכבים במים?', correctAnswer: 'עץ ונייר' },
    { text: 'מה השלב הראשון בפינוי?', correctAnswer: 'להפעיל אזעקה' },
  ];
  const graded = [
    { text: 'מה מכבים במים?', topic: FIRE },
    { text: 'מה השלב הראשון בפינוי?', topic: 'פינוי' },
  ];
  const weak = weakTopicQuestions(originals, graded, [FIRE]);
  assert.deepEqual(weak.map((q) => q.text), ['מה מכבים במים?']);
  const evidence = sequenceEvidence({ title: 'סוגי שריפות', text: 'שריפה מסוג A היא של חומרים מוצקים.', keyPoints: ['A מוצקים'], sources: [] }, weak);
  assert.deepEqual(evidence.map((p) => p.id), ['L1', 'Q1']);
  assert.ok(evidence.every((p) => !p.text.includes('פינוי')));
  assert.deepEqual(sequenceEvidence(null, []), []);
});

const stations: RetestStation[] = [
  { kind: 'trivia', title: 'שאלות', content: { questions: [{ text: 'q1', topic: 'A' }, { text: 'q2', topic: 'A' }] } },
  { kind: 'order', title: 'סדר', content: { rounds: [{ title: 'r1', cards: ['1', '2', '3'], topic: 'A' }, { title: 'r2', cards: ['1', '2', '3'], topic: 'B' }] } },
  { kind: 'riddle', title: 'חידה', content: { clue: 'c', answer: 'x', topic: 'B' } },
];
const retest = { questions: [], stations, stationIds: ['riddle1'] };
const games = new Map<string, GameForGrading>([
  ['trivia1', { type: 'trivia', settings: { questions: [{ text: 'q1', topic: 'A' }, { text: 'q2', topic: 'A' }] } }],
  ['order1', { type: 'order', settings: { rounds: [{ title: 'r1', topic: 'A' }, { title: 'r2', topic: 'B' }] } }],
]);

test('order and riddle stations count toward the retest score, by topic', () => {
  const docs = retestDocsOf(retest, ['trivia1', 'order1']);
  assert.deepEqual([...docs.keys()], ['trivia1', 'order1', 'riddle1']);
  assert.equal(docs.get('order1')?.kind, 'order');
  assert.equal(gradedRetestItems(games, docs), 3);
  const itemResults = [
    { itemId: 'trivia1', score: 20, questionAnswers: [{ questionIndex: 0, isCorrect: true }, { questionIndex: 1, isCorrect: true }] },
    { itemId: 'order1', score: 150, maxPossibleScore: 200 },
    { itemId: 'riddle1', score: 80, maxPossibleScore: 100 },
  ];
  const answers = retestAnswers(itemResults, games, docs);
  assert.equal(answers.length, 5);
  assert.deepEqual(scoreOf(answers), { correct: 4, total: 5, percent: 80 });
  assert.deepEqual(topicScores(answers, 60).map((t) => [t.topic, t.correct, t.total]), [['A', 3, 3], ['B', 1, 2]]);
  assert.equal(retestAnswers(itemResults.slice(0, 1), games, docs).length, 2);
});

test('a score-only station counts its rounds by the points, a riddle by whether it was solved', () => {
  assert.equal(correctItemsOf('order', 2, 200, 200), 2);
  assert.equal(correctItemsOf('order', 2, 100, 200), 1);
  assert.equal(correctItemsOf('order', 1, 50, 100), 0);
  assert.equal(correctItemsOf('order', 2, 0, 200), 0);
  assert.equal(correctItemsOf('riddle', 1, 40, 100), 1);
  assert.equal(correctItemsOf('riddle', 1, 0, 100), 0);
  assert.equal(scoredItemAnswers([{ itemId: 'x', score: 100 }], new Map([['x', { kind: 'trivia', topics: ['A'], texts: [''] }]])).length, 0);
});

test('an AI failure is tried again later, a few times over a few hours, then it is an error', () => {
  const delays = [1, 2, 3, 4].map(aiRetryDelayMs);
  assert.deepEqual(delays.map((ms) => ms / 60_000), [10, 30, 90, 120]);
  const totalHours = delays.reduce((sum, ms) => sum + ms, 0) / 3_600_000;
  assert.ok(totalHours > 3 && totalHours < 6);
  assert.equal(aiFailureOutcome('ai_failed', 1), 'retry');
  assert.equal(aiFailureOutcome('ai_failed', 4), 'retry');
  assert.equal(aiFailureOutcome('ai_failed', 5), 'error');
  assert.equal(aiFailureOutcome('no_material', 1), 'error');
  assert.equal(aiFailureOutcome('cost_cap', 0), 'hold');
});

test('the learning AI cost cap stops at the cap, and a zero cap means no cap', () => {
  assert.equal(overCostCap(10, 100), false);
  assert.equal(overCostCap(100, 100), true);
  assert.equal(overCostCap(1000, 0), false);
});

test('a learning link expires at its expiry time, and an older link without one keeps working', () => {
  const now = new Date('2026-12-17T10:00:00Z');
  assert.equal(linkExpired({ accessTokenExpiresAt: new Date('2026-12-17T09:59:00Z') }, now), true);
  assert.equal(linkExpired({ accessTokenExpiresAt: new Date('2026-12-18T10:00:00Z') }, now), false);
  assert.equal(linkExpired({}, now), false);
});
