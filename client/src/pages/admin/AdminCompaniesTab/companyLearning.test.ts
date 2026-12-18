import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moreLearningOf, quietSendHour, sameLearning } from './companyLearning';

const base = { enabled: true, passMark: 60, daysUntilRetest: 2 };

test('a setting the company never saved shows its default, and a saved one shows as saved', () => {
  const shown = moreLearningOf(base);
  assert.equal(shown.channel, 'email');
  assert.equal(shown.sendHour, 9);
  assert.equal(shown.daysToComplete, 3);
  assert.equal(shown.reminderHoursBefore, 24);
  assert.equal(shown.retestQuestions, 5);
  assert.equal(shown.retestFormat, 'mixed');
  assert.equal(shown.rounds, 1);
  assert.equal(shown.requireApproval, false);
  assert.equal(shown.lessonMaxWords, 150);
  assert.deepEqual(shown.refresh, { enabled: false, afterDays: 60, questions: 5 });
  assert.equal(moreLearningOf({ ...base, channel: 'both', rounds: 3 }).channel, 'both');
  assert.deepEqual(moreLearningOf({ ...base, refresh: { enabled: true, afterDays: 30, questions: 4 } }).refresh, { enabled: true, afterDays: 30, questions: 4 });
});

test('picking the default for a setting the company never saved is not an unsaved change', () => {
  assert.equal(sameLearning(base, { ...base, sendHour: 9, channel: 'email', hoursUntilRetest: 0 }), true);
  assert.equal(sameLearning(base, { ...base, refresh: { enabled: false, afterDays: 60, questions: 5 } }), true);
  assert.equal(sameLearning(base, { ...base, sendHour: 10 }), false);
  assert.equal(sameLearning(base, { ...base, refresh: { enabled: true, afterDays: 60, questions: 5 } }), false);
  assert.equal(sameLearning(base, { ...base, passMark: 70 }), false);
});

test('a send hour at night is flagged, since nothing goes out then', () => {
  assert.equal(quietSendHour(9), false);
  assert.equal(quietSendHour(20), false);
  assert.equal(quietSendHour(7), true);
  assert.equal(quietSendHour(21), true);
});
