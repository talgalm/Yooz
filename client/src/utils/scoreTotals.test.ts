import test from 'node:test';
import assert from 'node:assert/strict';
import { firstResultPerItem, runningTotal, stationHintPenaltyFor } from './scoreTotals';

test('the running total takes paid hints off and never goes below zero', () => {
  assert.equal(runningTotal([{ score: 30 }, { score: 20 }], 2, 4), 42);
  assert.equal(runningTotal([{ score: 3 }], 2, 4), 0);
  assert.equal(runningTotal([], 0, 4), 0);
});

test('the score of the item just finished can be added before it is in the list', () => {
  assert.equal(runningTotal([{ score: 10 }], 1, 4, 15), 21);
});

test('in time mode a paid station hint costs time only, so it takes no points', () => {
  assert.equal(stationHintPenaltyFor('time', 4), 0);
  assert.equal(stationHintPenaltyFor('points', 4), 4);
  assert.equal(stationHintPenaltyFor('both', 4), 4);
  assert.equal(stationHintPenaltyFor(undefined, 4), 4);
});

test('a result sent twice for the same item counts once', () => {
  const rows = [
    { itemIndex: 0, score: 10 },
    { itemIndex: 1, score: 20 },
    { itemIndex: 1, score: 20 },
    { itemIndex: 2, score: 5 },
  ];
  assert.deepEqual(firstResultPerItem(rows).map((r) => r.itemIndex), [0, 1, 2]);
  assert.equal(runningTotal(firstResultPerItem(rows), 0, 4), 35);
});
