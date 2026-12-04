import test from 'node:test';
import assert from 'node:assert/strict';
import { ballAnswerPoints, ballMaxScore } from './ballScoring';

test('each right answer is an equal share of 100, rounded down as the game does', () => {
  assert.equal(ballAnswerPoints(4), 25);
  assert.equal(ballAnswerPoints(8), 12);
  assert.equal(ballAnswerPoints(3), 33);
});

test('the max is what a perfect run can really score: every answer right and every ball in the bucket', () => {
  assert.equal(ballMaxScore(4), 108);
  assert.equal(ballMaxScore(8), 112);
  assert.equal(ballMaxScore(3), 105);
  assert.equal(ballMaxScore(9), 117);
  assert.equal(ballMaxScore(0), 0);
});
