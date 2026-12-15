import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveRetestAt, parseWeeklyLearning, sameLearning } from './companyLearning';
import { israelDayString } from '../../utils/israelTime';

const lessonSentAt = new Date('2026-12-10T07:00:00Z');
const now = new Date('2026-12-11T12:00:00Z');
const waiting = { status: 'lesson_sent' as const, lesson: { title: 'x' }, lessonSentAt, retest: { scheduledAt: new Date('2026-12-12T07:00:00Z') } };

test('changing the retest days to zero makes a waiting retest due now, counted from the lesson', () => {
  const at = liveRetestAt(waiting, { daysUntilRetest: 0, sendHour: 9 }, now);
  assert.equal(at?.getTime(), lessonSentAt.getTime());
  assert.ok(at && at <= now);
});

test('more days push a waiting retest later, from the day the lesson went out', () => {
  assert.equal(israelDayString(liveRetestAt(waiting, { daysUntilRetest: 4, sendHour: 9 }, now) as Date), '2026-12-14');
});

test('switching a waiting retest to hours counts them from the lesson', () => {
  assert.equal(liveRetestAt(waiting, { daysUntilRetest: 0, hoursUntilRetest: 3, sendHour: 9 }, now)?.toISOString(), '2026-12-10T10:00:00.000Z');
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

test('a missing hours value counts as zero when two settings are compared', () => {
  assert.equal(sameLearning({ enabled: true, passMark: 60, daysUntilRetest: 2 }, { enabled: true, passMark: 60, daysUntilRetest: 2, hoursUntilRetest: 0 }), true);
  assert.equal(sameLearning({ enabled: true, passMark: 60, daysUntilRetest: 2 }, { enabled: true, passMark: 70, daysUntilRetest: 2 }), false);
});
