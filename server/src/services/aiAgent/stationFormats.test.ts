import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanContent, cleanText, crossStationDuplicates, STATION_FORMATS, tidyStation, validateStation, withoutStepNumbers } from './stationFormats';
import { blockingProblems, coverageFrom, limitsFor, sanitizePlan, webTargets, writingReserve } from './agentRunner';
import { evidenceFull, writeSchema } from './agentPrompts';
import { CHUNK_WORDS } from './chunking';
import { similarityScore, topBySimilarity } from './vectorSearch';
import { STATION_KINDS, type Evidence, type GenerationPlan } from './types';

const sources = new Set(['P1', 'P2', 'W1']);

function triviaQuestion(text: string, extra: Record<string, unknown> = {}) {
  return { text, answers: ['קסדה', 'כפפות', 'נעליים', 'אפוד'], correctIndex: 0, explanation: 'הקסדה מגינה על הראש.', sourceIds: ['P1'], ...extra };
}

test('a valid trivia station passes and becomes questions with exactly one correct answer', () => {
  const content = { questions: [triviaQuestion('מה מגן על הראש?'), triviaQuestion('מה חובה באתר?'), triviaQuestion('מה לובשים בגובה?')] };
  assert.deepEqual(validateStation('trivia', content, sources), []);
  const settings = STATION_FORMATS.trivia.toSettings(content) as { questions: { answers: { isCorrect: boolean; explanation?: string }[] }[] };
  assert.equal(settings.questions[0].answers.filter((a) => a.isCorrect).length, 1);
  assert.equal(settings.questions[0].answers[0].explanation, 'הקסדה מגינה על הראש.');
});

test('trivia checks catch a missing source, an unknown source, duplicates and a bad correct index', () => {
  const content = {
    questions: [
      triviaQuestion('מה מגן על הראש?', { sourceIds: [] }),
      triviaQuestion('מה מגן על הראש?', { sourceIds: ['P9'] }),
      triviaQuestion('שאלה שלישית ארוכה', { correctIndex: 7 }),
    ],
  };
  const codes = validateStation('trivia', content, sources).map((p) => p.code);
  assert.ok(codes.includes('missing_source'));
  assert.ok(codes.includes('unknown_source'));
  assert.ok(codes.includes('duplicate'));
  assert.ok(codes.includes('one_correct'));
});

test('true/false needs both true and false statements', () => {
  const statements = Array.from({ length: 4 }, (_, i) => ({ text: `משפט נכון מספר ${i}`, isTrue: true, sourceIds: ['P1'] }));
  assert.ok(validateStation('trueFalse', { statements }, sources).some((p) => p.code === 'both_values'));
});

test('ball game answers must be short enough for a ball', () => {
  const question = { text: 'מה הגובה שבו חובה רתמה?', correct: 'שני מטרים מעל הקרקע בכל אתר בנייה', wrong: ['מטר', 'שלושה', 'חמישה'], sourceIds: ['P2'] };
  assert.ok(validateStation('ballGame', { questions: [question, question, question] }, sources).some((p) => p.code === 'too_long'));
});

test('a riddle answer may not appear in its clue, and must be a short term', () => {
  const codes = validateStation('riddle', { clue: 'זה הדבר שנקרא קסדה ומגן על הראש', answer: 'קסדה', successMessage: 'כל הכבוד', sourceIds: ['P1'] }, sources).map((p) => p.code);
  assert.ok(codes.includes('answer_format'));
  assert.deepEqual(validateStation('riddle', { clue: 'אני יושבת על הראש ומגינה עליו', answer: 'קסדה', successMessage: 'כל הכבוד', sourceIds: ['P1'] }, sources), []);
});

test('order cards are stored in the correct order and golf is off', () => {
  const settings = STATION_FORMATS.order.toSettings({ rounds: [{ title: 'סדרו את השלבים', cards: ['א', 'ב', 'ג'], sourceIds: ['P1'] }] });
  assert.deepEqual(settings, { mode: 'quiz', rounds: [{ title: 'סדרו את השלבים', cards: ['א', 'ב', 'ג'] }], scoring: { firstAttemptPoints: 100, retryPoints: 50, speedBonus: false }, golfChallenge: false });
});

test('feedback and photo missions need no sources', () => {
  assert.deepEqual(validateStation('feedback', { title: 'משוב', introText: 'ספרו לנו', items: [{ type: 'slider', text: 'כמה נהניתם?' }, { type: 'text', text: 'מה היה חסר?' }] }, new Set()), []);
  assert.deepEqual(validateStation('photoTask', { header: 'צלמו', description: 'משימות', missions: [{ title: 'סלפי עם קסדה', description: 'צלמו את עצמכם' }] }, new Set()), []);
});

test('long dashes from the model become plain hyphens', () => {
  const settings = STATION_FORMATS.text.toSettings({ content: 'שלב ראשון — שלב שני' }) as { content: string };
  assert.equal(settings.content, 'שלב ראשון - שלב שני');
});

test('the same question in two stations is flagged on the later one', () => {
  const a = { kind: 'trivia' as const, content: { questions: [triviaQuestion('מה מגן על הראש?')] } };
  const b = { kind: 'ballGame' as const, content: { questions: [{ text: 'מה מגן על הראש?', correct: 'קסדה', wrong: ['א', 'ב', 'ג'] }] } };
  assert.deepEqual(crossStationDuplicates([a, b]), [1]);
});

test('coverage marks bank, web, mixed and missing topics, and ignores unknown ids', () => {
  const evidence: Evidence[] = [
    { id: 'P1', kind: 'bank', text: 'a' },
    { id: 'W1', kind: 'web', text: 'b' },
  ];
  const coverage = coverageFrom(['א', 'ב', 'ג', 'ד'], [
    { topic: 'א', evidenceIds: ['P1'] },
    { topic: 'ב', evidenceIds: ['P1', 'W1'] },
    { topic: 'ג', evidenceIds: ['W1', 'X5'] },
  ], evidence);
  assert.deepEqual(coverage.map((c) => c.status), ['covered', 'partly_web', 'web', 'missing']);
  assert.deepEqual(coverage[2].evidenceIds, ['W1']);
});

test('a plan keeps only real evidence, drops sourceless stations and respects the station count', () => {
  const raw: GenerationPlan = {
    activities: [{
      title: 'בטיחות',
      intro: 'ברוכים הבאים',
      outro: 'סיימתם',
      stations: [
        { kind: 'text', title: 'הסבר', teaches: 'x', topic: 'א', evidenceIds: ['P1'] },
        { kind: 'trivia', title: 'בלי מקור', teaches: 'x', topic: 'ב', evidenceIds: ['P99'] },
        { kind: 'feedback', title: 'משוב', teaches: 'x', topic: '', evidenceIds: [] },
        { kind: 'trueFalse', title: 'עוד', teaches: 'x', topic: 'א', evidenceIds: ['P1'] },
      ],
    }],
    notes: '',
  };
  const plan = sanitizePlan(raw, { stationCount: 2, activityCount: 1, manualKinds: [], evidenceIds: new Set(['P1']), mode: 'topic' });
  assert.deepEqual(plan.activities[0].stations.map((s) => s.kind), ['text', 'feedback']);
});

test('in manual mode the chosen kinds win over what the model planned', () => {
  const raw: GenerationPlan = { activities: [{ title: 't', intro: '', outro: '', stations: [{ kind: 'trivia', title: 'a', teaches: '', topic: '', evidenceIds: ['P1'] }, { kind: 'trivia', title: 'b', teaches: '', topic: '', evidenceIds: ['P1'] }] }], notes: '' };
  const plan = sanitizePlan(raw, { stationCount: 5, activityCount: 1, manualKinds: ['order', 'riddle'], evidenceIds: new Set(['P1']), mode: 'manual' });
  assert.deepEqual(plan.activities[0].stations.map((s) => s.kind), ['order', 'riddle']);
});

test('saving is blocked only by problems that would break a game', () => {
  const ok = { kind: 'trivia' as const, title: 't', description: '', evidenceIds: [], problems: [], attempts: 1, content: { questions: [triviaQuestion('a?? אחת'), triviaQuestion('b?? שתיים'), triviaQuestion('c?? שלוש', { sourceIds: [] })] } };
  const broken = { ...ok, content: { questions: [triviaQuestion('a?? אחת', { correctIndex: 9 })] } };
  assert.deepEqual(blockingProblems([{ title: 'x', intro: '', outro: '', stations: [ok] }], sources), []);
  assert.equal(blockingProblems([{ title: 'x', intro: '', outro: '', stations: [broken] }], sources).length, 1);
});

test('the fallback search ranks by meaning score between 0 and 1', () => {
  assert.equal(similarityScore([1, 0], [1, 0]), 1);
  assert.equal(similarityScore([1, 0], [-1, 0]), 0);
  const top = topBySimilarity([1, 0], [{ id: 'a', embedding: [0, 1] }, { id: 'b', embedding: [1, 0.1] }], 1);
  assert.equal(top[0].id, 'b');
});

test('internet search goes only to uncovered topics in "gaps", to all topics in "allowed", and never when off', () => {
  const coverage = [
    { topic: 'א', status: 'covered' as const, evidenceIds: ['P1'] },
    { topic: 'ב', status: 'missing' as const, evidenceIds: [] },
  ];
  assert.deepEqual(webTargets(coverage, 'gaps'), ['ב']);
  assert.deepEqual(webTargets(coverage, 'allowed'), ['ב', 'א']);
  assert.deepEqual(webTargets(coverage, 'off'), []);
});

test('HTML and markdown from the model become plain text with paragraphs', () => {
  assert.equal(cleanText('<p>שלב **ראשון**</p><p>שלב שני<br>שורה</p>'), 'שלב ראשון\n\nשלב שני\nשורה');
  assert.equal(cleanText('## כותרת\nטקסט'), 'כותרת\nטקסט');
  assert.deepEqual(cleanContent({ questions: [{ text: '<b>מה?</b>', ok: true, n: 2 }] }), { questions: [{ text: 'מה?', ok: true, n: 2 }] });
});

test('a reworded topic still matches, and a topic the research never closed falls back to its search hits', () => {
  const evidence: Evidence[] = [{ id: 'P1', kind: 'bank', text: 'a' }, { id: 'P2', kind: 'bank', text: 'b' }];
  const hits = new Map([['ציוד מגן', ['P2']], ['עבודה בגובה', ['P1']]]);
  const closed = coverageFrom(['עבודה  בגובה', 'ציוד מגן'], [{ topic: 'עבודה בגובה ', evidenceIds: ['P1'] }], evidence, hits);
  assert.deepEqual(closed.map((c) => c.evidenceIds), [['P1'], ['P2']]);
  const judgedEmpty = coverageFrom(['עבודה בגובה'], [{ topic: 'עבודה בגובה', evidenceIds: [] }], evidence, hits);
  assert.equal(judgedEmpty[0].status, 'missing');
  const neverClosed = coverageFrom(['עבודה בגובה'], null, evidence, hits);
  assert.deepEqual(neverClosed[0].evidenceIds, ['P1']);
});

test('in manual mode a kind the model left out is kept and built on a covered topic', () => {
  const raw: GenerationPlan = { activities: [{ title: 't', intro: '', outro: '', stations: [{ kind: 'trivia', title: 'a', teaches: '', topic: '', evidenceIds: ['P1'] }] }], notes: '' };
  const plan = sanitizePlan(raw, {
    stationCount: 3,
    activityCount: 1,
    manualKinds: ['text', 'trivia', 'riddle'],
    evidenceIds: new Set(['P1', 'P2']),
    mode: 'manual',
    coverage: [{ topic: 'ציוד מגן', status: 'covered', evidenceIds: ['P2'] }],
  });
  assert.deepEqual(plan.activities[0].stations.map((s) => s.kind), ['text', 'trivia', 'riddle']);
  assert.deepEqual(plan.activities[0].stations[1].evidenceIds, ['P2']);
  assert.equal(plan.activities[0].stations[2].topic, 'ציוד מגן');
});

test('the action budget grows with the station count, so the largest request can finish', () => {
  for (const stations of [1, 8, 60]) {
    assert.ok(limitsFor(stations).maxActions - writingReserve(stations) >= 20);
  }
  assert.ok(limitsFor(60).maxMinutes > limitsFor(8).maxMinutes);
});

test('the station name and description never take the place of a format field', () => {
  for (const kind of STATION_KINDS) {
    const schema = writeSchema(kind) as { properties: Record<string, unknown>; required: string[] };
    assert.ok(schema.properties.stationTitle && schema.properties.stationDescription);
    assert.equal(new Set(schema.required).size, schema.required.length);
  }
  assert.ok((writeSchema('photoTask') as { properties: Record<string, unknown> }).properties.description);
  assert.ok((writeSchema('enteringText') as { properties: Record<string, unknown> }).properties.title);
});

test('a full bank passage reaches the model uncut', () => {
  const text = Array.from({ length: CHUNK_WORDS }, () => 'מילהארוכה').join(' ');
  assert.ok(evidenceFull({ id: 'P1', kind: 'bank', text }).endsWith(text));
});

test('cards that say their own place lose the number, and only when all of them do', () => {
  const bare = ['עוצרים', 'מנתקים', 'נועלים'];
  for (const numbered of [['1. עוצרים', '2. מנתקים', '3. נועלים'], ['1) עוצרים', '2) מנתקים', '3) נועלים'], ['1 - עוצרים', '2 - מנתקים', '3 - נועלים'], ['שלב 1: עוצרים', 'שלב 2: מנתקים', 'שלב 3: נועלים']]) assert.deepEqual(withoutStepNumbers(numbered), bare);
  assert.deepEqual(withoutStepNumbers(['Step 1: stop', 'Step 2: lock']), ['stop', 'lock']);
  for (const kept of [bare, ['2. עוצרים', '1. מנתקים', '3. נועלים'], ['1. עוצרים', 'מנתקים', '3. נועלים'], ['1.5 מטר', '2.5 מטר', '3.5 מטר'], ['1', '2', '3'], ['1.', '2.', '3.'], ['1-3 דקות', '2-4 דקות', '3-5 דקות']]) assert.deepEqual(withoutStepNumbers(kept), kept);
  assert.deepEqual(tidyStation('order', { rounds: [{ title: 'סדרו', cards: ['1. עוצרים', '2. נועלים'], sourceIds: ['P1'] }] }), { rounds: [{ title: 'סדרו', cards: ['עוצרים', 'נועלים'], sourceIds: ['P1'] }] });
  const trivia = { questions: [triviaQuestion('1. מה מגן על הראש?')] };
  assert.equal(tidyStation('trivia', trivia), trivia);
});
