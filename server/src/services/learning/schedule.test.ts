import { test } from 'node:test';
import assert from 'node:assert/strict';
import { israelDayAt, isQuietTime, nextSendTime, reminderSendAt, RETEST_FINISH_GRACE_MS, retestClosesAt, retestDueAt, retestSendAt } from './schedule';
import { israelDayString, israelHour } from '../../utils/israelTime';

const at = (iso: string) => new Date(iso);

test('the send hour stays the same across both clock changes', () => {
  assert.equal(israelHour(israelDayAt(at('2026-03-26T10:00:00Z'), 1, 9)), 9);
  assert.equal(israelDayAt(at('2026-03-26T10:00:00Z'), 1, 9).toISOString(), '2026-03-27T06:00:00.000Z');
  assert.equal(israelHour(israelDayAt(at('2026-10-24T10:00:00Z'), 1, 9)), 9);
  assert.equal(israelDayAt(at('2026-10-24T10:00:00Z'), 1, 9).toISOString(), '2026-10-25T07:00:00.000Z');
  assert.equal(israelHour(retestDueAt(at('2026-03-25T10:00:00Z'), { daysToComplete: 2, sendHour: 9 })), 9);
});

test('nights are quiet: from 21:00 the next send is 08:00 the next morning', () => {
  assert.equal(isQuietTime(at('2026-12-08T18:59:00Z')), false);
  assert.equal(isQuietTime(at('2026-12-08T19:00:00Z')), true);
  assert.equal(nextSendTime(at('2026-12-08T20:00:00Z')).toISOString(), '2026-12-09T06:00:00.000Z');
  assert.equal(nextSendTime(at('2026-12-09T01:30:00Z')).toISOString(), '2026-12-09T06:00:00.000Z');
  assert.equal(isQuietTime(at('2026-12-09T06:00:00Z')), false);
  assert.equal(nextSendTime(at('2026-07-08T20:00:00Z')).toISOString(), '2026-07-09T05:00:00.000Z');
});

test('Shabbat is quiet from Friday 14:00 until Sunday 08:00', () => {
  assert.equal(isQuietTime(at('2026-12-11T11:59:00Z')), false);
  assert.equal(nextSendTime(at('2026-12-11T12:00:00Z')).toISOString(), '2026-12-13T06:00:00.000Z');
  assert.equal(nextSendTime(at('2026-12-12T10:00:00Z')).toISOString(), '2026-12-13T06:00:00.000Z');
  assert.equal(nextSendTime(at('2026-12-12T19:30:00Z')).toISOString(), '2026-12-13T06:00:00.000Z');
  assert.equal(nextSendTime(at('2026-12-10T20:00:00Z')).toISOString(), '2026-12-11T06:00:00.000Z');
});

test('a lesson at 22:00 with a 4 hour delay sends the retest at 08:00, not 02:00', () => {
  const lessonAt = at('2026-12-08T20:00:00Z');
  const sendAt = retestSendAt(lessonAt, { daysUntilRetest: 0, hoursUntilRetest: 4, sendHour: 9 });
  assert.equal(israelDayString(sendAt), '2026-12-09');
  assert.equal(israelHour(sendAt), 8);
  assert.equal(retestSendAt(at('2026-12-10T08:00:00Z'), { daysUntilRetest: 1, sendHour: 9 }).toISOString(), '2026-12-11T07:00:00.000Z');
  assert.equal(retestSendAt(at('2026-12-10T08:00:00Z'), { daysUntilRetest: 1, sendHour: 15 }).toISOString(), '2026-12-13T06:00:00.000Z');
});

test('a reminder that falls at night or on Shabbat waits for the morning, and is skipped when that is too late', () => {
  const dueSunday = at('2026-12-13T07:00:00Z');
  assert.equal(reminderSendAt(dueSunday, { reminderHoursBefore: 24 })?.toISOString(), '2026-12-13T06:00:00.000Z');
  assert.equal(reminderSendAt(at('2026-12-13T05:00:00Z'), { reminderHoursBefore: 24 }), null);
  assert.equal(reminderSendAt(at('2026-12-09T07:00:00Z'), { reminderHoursBefore: 24 })?.toISOString(), '2026-12-08T07:00:00.000Z');
  assert.equal(reminderSendAt(at('2026-12-09T07:00:00Z'), { reminderHoursBefore: 24 }, at('2026-12-08T08:00:00Z')), null);
  assert.equal(reminderSendAt(at('2026-12-09T07:00:00Z'), { reminderHoursBefore: 0 }), null);
});

test('a retest started before its deadline stays open for a grace period to finish', () => {
  const dueAt = at('2026-12-09T07:00:00Z');
  assert.equal(retestClosesAt({ dueAt })?.getTime(), dueAt.getTime());
  assert.equal(retestClosesAt({ dueAt, startedAt: at('2026-12-09T06:55:00Z') })?.getTime(), dueAt.getTime() + RETEST_FINISH_GRACE_MS);
  assert.equal(retestClosesAt({ dueAt, startedAt: at('2026-12-09T07:05:00Z') })?.getTime(), dueAt.getTime());
  assert.equal(retestClosesAt({}), null);
});
