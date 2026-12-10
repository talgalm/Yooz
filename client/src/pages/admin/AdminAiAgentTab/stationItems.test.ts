import test from 'node:test';
import assert from 'node:assert/strict';
import { itemReference, itemSourceIds, stationItems } from './stationItems.js';

const trivia = {
  kind: 'trivia' as const,
  title: 'Reporting',
  evidenceIds: ['b1', 'b2'],
  content: {
    questions: [
      { text: 'When do you report a near miss?', answers: ['Same day', 'Never'], correctIndex: 0, sourceIds: ['b2'] },
      { text: 'Who do you tell?', answers: ['The site manager', 'Nobody'], correctIndex: 0, sourceIds: [] },
    ],
  },
};

test('lists the items of a station', () => {
  assert.equal(stationItems(trivia).length, 2);
  assert.equal(stationItems({ kind: 'text', content: { content: 'x' } }).length, 0);
});

test('uses the item sources and falls back to the station sources', () => {
  assert.deepEqual(itemSourceIds(trivia, 0), ['b2']);
  assert.deepEqual(itemSourceIds(trivia, 1), ['b1', 'b2']);
  assert.deepEqual(itemSourceIds({ kind: 'text', content: { content: 'x', sourceIds: ['w1'] }, evidenceIds: ['b1'] }, 0), ['w1']);
});

test('builds the reference text from the title and the current item', () => {
  const reference = itemReference(trivia, 0);
  assert.ok(reference.includes('near miss'));
  assert.ok(!reference.includes('Who do you tell'));
});
