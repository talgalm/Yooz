import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLearning, companyExtras, liveRetestAt, MIN_RESCHEDULE_MS, parseWeeklyLearning, sameLearning } from './companyLearning';
import { israelDayString } from '../../utils/israelTime';
import { DEFAULT_PLAN, weeklyLearning } from '../weekly/weeklyRunner';

const lessonSentAt = new Date('2026-12-07T07:00:00Z');
const now = new Date('2026-12-08T10:00:00Z');
const waiting = { status: 'lesson_sent' as const, lesson: { title: 'x' }, lessonSentAt, retest: { scheduledAt: new Date('2026-12-09T07:00:00Z') } };

test('a settings change never brings a waiting retest closer than an hour from now', () => {
  const at = liveRetestAt(waiting, { daysUntilRetest: 0, sendHour: 9 }, now);
  assert.equal(at?.getTime(), now.getTime() + MIN_RESCHEDULE_MS);
  assert.equal(liveRetestAt(waiting, { daysUntilRetest: 0, hoursUntilRetest: 3, sendHour: 9 }, now)?.getTime(), now.getTime() + MIN_RESCHEDULE_MS);
});

test('a retest already due within the hour keeps its time instead of moving later', () => {
  const soon = new Date(now.getTime() + 10 * 60_000);
  assert.equal(liveRetestAt({ ...waiting, retest: { scheduledAt: soon } }, { daysUntilRetest: 0, sendHour: 9 }, now)?.getTime(), soon.getTime());
});

test('more days push a waiting retest later, from the day the lesson went out', () => {
  assert.equal(israelDayString(liveRetestAt(waiting, { daysUntilRetest: 4, sendHour: 9 }, now) as Date), '2026-12-11');
});

test('switching a waiting retest to hours counts them from the lesson, and skips the night', () => {
  assert.equal(liveRetestAt(waiting, { daysUntilRetest: 0, hoursUntilRetest: 30, sendHour: 9 }, now)?.toISOString(), '2026-12-08T13:00:00.000Z');
  assert.equal(liveRetestAt(waiting, { daysUntilRetest: 0, hoursUntilRetest: 36, sendHour: 9 }, now)?.toISOString(), '2026-12-09T06:00:00.000Z');
});

test('the company learning carries every setting it has to the weekly test, defaults for the rest', () => {
  const parsed = parseWeeklyLearning({ enabled: true, passMark: 70, daysUntilRetest: 1, channel: 'whatsapp', rounds: 2, requireApproval: true, refresh: { enabled: true, afterDays: 30, questions: 4 } });
  assert.deepEqual(parsed, { enabled: true, passMark: 70, daysUntilRetest: 1, hoursUntilRetest: 0, channel: 'whatsapp', rounds: 2, requireApproval: true, refresh: { enabled: true, afterDays: 30, questions: 4 } });
  const settings = weeklyLearning({ ...DEFAULT_PLAN, learning: parsed! }, 'boss@company.co');
  assert.equal(settings?.channel, 'whatsapp');
  assert.equal(settings?.rounds, 2);
  assert.equal(settings?.requireApproval, true);
  assert.deepEqual(settings?.refresh, { enabled: true, afterDays: 30, questions: 4 });
  assert.equal(settings?.passMark, 70);
  assert.equal(settings?.contactEmail, 'boss@company.co');
  const plain = weeklyLearning({ ...DEFAULT_PLAN, learning: { enabled: true, passMark: 60, daysUntilRetest: 2 } });
  assert.equal(plain?.channel, 'email');
  assert.equal(plain?.rounds, 1);
  assert.equal(plain?.requireApproval, false);
  assert.equal(weeklyLearning({ ...DEFAULT_PLAN, learning: { enabled: false, passMark: 60, daysUntilRetest: 2 } }), null);
  assert.deepEqual(companyExtras({ rounds: 9, channel: 'fax', passMark: 80 }), { rounds: 3, channel: 'email' });
});

test('a retest already sent, or one with no lesson before it, keeps its time', () => {
  assert.equal(liveRetestAt({ ...waiting, status: 'retest_sent' }, { daysUntilRetest: 0, sendHour: 9 }, now), null);
  assert.equal(liveRetestAt({ ...waiting, lesson: null }, { daysUntilRetest: 0, sendHour: 9 }, now), null);
  assert.equal(liveRetestAt({ ...waiting, retest: {} }, { daysUntilRetest: 0, sendHour: 9 }, now), null);
});

test('a remedial learning setting from the admin is checked before it is saved', () => {
  assert.deepEqual(parseWeeklyLearning({ enabled: true, passMark: 70, daysUntilRetest: 0, hoursUntilRetest: 0.25 }), { enabled: true, passMark: 70, daysUntilRetest: 0, hoursUntilRetest: 0.25 });
  assert.deepEqual(parseWeeklyLearning({ enabled: false, passMark: 60, daysUntilRetest: 2 }), { enabled: false, passMark: 60, daysUntilRetest: 2, hoursUntilRetest: 0 });
  assert.equal(parseWeeklyLearning({ enabled: 'yes', passMark: 60, daysUntilRetest: 2 }), null);
  assert.equal(parseWeeklyLearning({ enabled: true, passMark: 0, daysUntilRetest: 2 }), null);
  assert.equal(parseWeeklyLearning({ enabled: true, passMark: 60, daysUntilRetest: 15 }), null);
  assert.equal(parseWeeklyLearning({ enabled: true, passMark: 60, daysUntilRetest: 0, hoursUntilRetest: 400 }), null);
  assert.equal(parseWeeklyLearning(null), null);
});

test('every company learning setting is checked before it is saved, and a bad one names its field', () => {
  const full = { enabled: true, passMark: 70, daysUntilRetest: 2, channel: 'sms', sendHour: 8, daysToComplete: 5, reminderHoursBefore: 12, retestQuestions: 6, retestFormat: 'trueFalse', rounds: 2, requireApproval: true, lessonMaxWords: 250, webSearch: false, lessonMedia: true, refresh: { enabled: true, afterDays: 30, questions: 4 } };
  assert.deepEqual(checkLearning(full), { learning: { ...full, hoursUntilRetest: 0 } });
  assert.deepEqual(checkLearning({ ...full, channel: 'both', sendHour: 0, reminderHoursBefore: 0, rounds: 3, retestFormat: 'mixed' }).learning?.channel, 'both');
  const bad: [string, unknown][] = [
    ['channel', 'fax'], ['channel', 3], ['sendHour', 24], ['sendHour', 8.5], ['sendHour', '9'], ['daysToComplete', 0], ['daysToComplete', 15],
    ['reminderHoursBefore', -1], ['reminderHoursBefore', 73], ['retestQuestions', 2], ['retestQuestions', 9], ['retestFormat', 'essay'],
    ['rounds', 0], ['rounds', 4], ['rounds', true], ['requireApproval', 'yes'], ['lessonMaxWords', 59], ['lessonMaxWords', 401],
    ['webSearch', 1], ['lessonMedia', 'no'], ['refresh', 'weekly'], ['refresh', [true]], ['refresh', { enabled: 'on' }],
    ['refresh', { enabled: true, afterDays: 6 }], ['refresh', { enabled: true, afterDays: 366 }], ['refresh', { enabled: true, questions: 9 }],
  ];
  for (const [field, value] of bad) {
    assert.deepEqual(checkLearning({ ...full, [field]: value }), { invalid: field }, `${field} = ${JSON.stringify(value)}`);
    assert.equal(parseWeeklyLearning({ ...full, [field]: value }), null);
  }
  assert.deepEqual(checkLearning({ ...full, enabled: undefined }), { invalid: 'enabled' });
  assert.deepEqual(checkLearning({ ...full, passMark: 101 }), { invalid: 'passMark' });
  assert.deepEqual(checkLearning({ ...full, daysUntilRetest: -1 }), { invalid: 'daysUntilRetest' });
  assert.deepEqual(checkLearning({ ...full, hoursUntilRetest: 'soon' }), { invalid: 'hoursUntilRetest' });
});

test('a company setting left out or null stays unset, and a refresh with only the switch gets the default days and questions', () => {
  assert.deepEqual(checkLearning({ enabled: true, passMark: 60, daysUntilRetest: 2, sendHour: null, channel: undefined }).learning, { enabled: true, passMark: 60, daysUntilRetest: 2, hoursUntilRetest: 0 });
  assert.deepEqual(parseWeeklyLearning({ enabled: true, passMark: 60, daysUntilRetest: 2, refresh: { enabled: true } })?.refresh, { enabled: true, afterDays: 60, questions: 5 });
});

test('a missing hours value counts as zero when two settings are compared', () => {
  assert.equal(sameLearning({ enabled: true, passMark: 60, daysUntilRetest: 2 }, { enabled: true, passMark: 60, daysUntilRetest: 2, hoursUntilRetest: 0 }), true);
  assert.equal(sameLearning({ enabled: true, passMark: 60, daysUntilRetest: 2 }, { enabled: true, passMark: 70, daysUntilRetest: 2 }), false);
  assert.equal(sameLearning({ enabled: true, passMark: 60, daysUntilRetest: 2 }, { enabled: true, passMark: 60, daysUntilRetest: 2, rounds: 2 }), false);
  assert.equal(sameLearning({ enabled: true, passMark: 60, daysUntilRetest: 2, refresh: { enabled: true, afterDays: 30, questions: 5 } }, { enabled: true, passMark: 60, daysUntilRetest: 2, refresh: { enabled: true, afterDays: 30, questions: 5 } }), true);
});
