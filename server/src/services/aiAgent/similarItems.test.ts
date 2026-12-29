import { test } from 'node:test';
import assert from 'node:assert/strict';
import { similarItems } from './similarItems';
import type { DraftStation, StationKind } from './types';

const station = (kind: StationKind, content: Record<string, unknown>): DraftStation => ({ kind, title: '', description: '', content, evidenceIds: [], problems: [], attempts: 1 });
const question = (text: string, answer: string) => ({ text, answers: ['אחר', answer], correctIndex: 1 });

const stations = [
  station('trivia', { questions: [question('תוך כמה דקות מתקשרים למוקד אחרי תאונה?', '10 דקות'), question('מי מאשר עבודה בגובה?', 'מנהל העבודה')] }),
  station('order', { rounds: [{ title: 'תוך כמה דקות מתקשרים למוקד', cards: ['א', 'ב', 'ג'] }] }),
  station('trueFalse', { statements: [{ text: 'למוקד מתקשרים תוך 10 דקות מהתאונה.', isTrue: true }, { text: 'את הרתמה בודקים לפני כל שימוש.', isTrue: true }] }),
];

test('items about the same fact are paired across stations and kinds, by the numbers the check sees', () => {
  assert.deepEqual(similarItems(stations, [0, 1, 2]), [['1.1', '3.1']]);
});

test('only the stations being checked are compared, and broken content is no reason to fail', () => {
  assert.deepEqual(similarItems(stations, [0]), []);
  assert.deepEqual(similarItems([station('trivia', {}), station('trivia', { questions: [null, {}] }), station('riddle', { clue: 'א' })], [0, 1, 2]), []);
});
