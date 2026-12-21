import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { retestFollowUp, testFollowUp } from './failNote';
import { DEFAULT_LEARNING_SETTINGS } from './settings';

const on = (passMark: number, enabled = true) => ({ ...DEFAULT_LEARNING_SETTINGS, enabled, passMark });
const workerTest = { status: 'live' as const, connectionType: 'single' as const, loginFields: ['phone'], organizationId: new Types.ObjectId() };

test('a failed first test is followed by a lesson and a retest, unless the test sends nothing', () => {
  assert.deepEqual(testFollowUp({ ...workerTest, learning: on(70) }), { passMark: 70, next: 'lesson' });
  assert.equal(testFollowUp({ ...workerTest, learning: on(70, false) }), null);
  assert.equal(testFollowUp({ ...workerTest, status: 'preview', learning: on(70) }), null);
  assert.equal(testFollowUp({ ...workerTest, connectionType: 'group', learning: on(70) }), null);
  assert.equal(testFollowUp({ ...workerTest, learning: undefined }), null);
});

test('a failed retest is followed by a new lesson while rounds are left, and by nothing after the last', () => {
  const open = { status: 'retest_sent' as const, kind: 'remedial' as const, stationKinds: ['trivia' as const, 'trueFalse' as const] };
  assert.deepEqual(retestFollowUp({ ...open, round: 1, settings: { passMark: 80, rounds: 2 } }), { passMark: 80, next: 'new_lesson' });
  assert.deepEqual(retestFollowUp({ ...open, round: 2, settings: { passMark: 80, rounds: 2 } }), { passMark: 80, next: 'none' });
  assert.deepEqual(retestFollowUp({ ...open, kind: 'refresh', round: 0, settings: { passMark: 80, rounds: 1 } }), { passMark: 80, next: 'lesson' });
});

test('no line when the screen cannot tell the result like the server, or the retest is no longer open', () => {
  const settings = { passMark: 80, rounds: 3 };
  assert.equal(retestFollowUp({ status: 'retest_sent', round: 1, settings, stationKinds: ['trivia', 'order'] }), null);
  assert.equal(retestFollowUp({ status: 'retest_sent', round: 1, settings, stationKinds: ['trivia', 'riddle'] }), null);
  assert.equal(retestFollowUp({ status: 'cancelled', round: 1, settings, stationKinds: ['trivia'] }), null);
});
