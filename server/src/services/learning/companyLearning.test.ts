import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveRetestAt } from './companyLearning';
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
