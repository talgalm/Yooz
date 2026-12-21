import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import type { IWeeklyPlan } from '../../models';
import {
  closingCutoff,
  companyDeadline,
  DEFAULT_WEEKLY_DEADLINE,
  deadlineFor,
  MISSED_LISTED,
  missedList,
  ownDeadline,
  parsePlanDeadline,
  parseWeeklyDeadline,
  publishedDeadline,
  weekDeadlineView,
  WEEKLY_FINISH_GRACE_MS,
  weeklyDueAt,
  weeklyOpenFor,
  weeklyStartStatus,
} from './deadline';
import { weeklyMissedMessage, weeklyReminderMessage } from './deadlineMessages';
import { workerEmailOf } from './notifyChannel';

const at = (iso: string) => new Date(iso);
const HOUR_MS = 60 * 60 * 1000;
const plan = (audience: string, deadline?: IWeeklyPlan['deadline']) => ({ audience, enabled: true, daysOfWeek: [0], hour: 8, stationCount: 5, language: 'he' as const, notifyWorkers: true, learning: { enabled: true, passMark: 60, daysUntilRetest: 2 }, deadline });

test('the weekly deadline accepts whole days 0-14, hours 0-72 and a yes or no report', () => {
  assert.deepEqual(parseWeeklyDeadline({ daysToComplete: 6, reminderHoursBefore: 24, reportMissed: true }), { daysToComplete: 6, reminderHoursBefore: 24, reportMissed: true });
  assert.deepEqual(parseWeeklyDeadline({ daysToComplete: '0', reminderHoursBefore: 0, reportMissed: false }), { daysToComplete: 0, reminderHoursBefore: 0, reportMissed: false });
  assert.equal(parseWeeklyDeadline({ daysToComplete: 15, reminderHoursBefore: 24, reportMissed: true }), null);
  assert.equal(parseWeeklyDeadline({ daysToComplete: 2.5, reminderHoursBefore: 24, reportMissed: true }), null);
  assert.equal(parseWeeklyDeadline({ daysToComplete: 6, reminderHoursBefore: 73, reportMissed: true }), null);
  assert.equal(parseWeeklyDeadline({ daysToComplete: 6, reminderHoursBefore: 24 }), null);
  assert.equal(parseWeeklyDeadline({ daysToComplete: null, reminderHoursBefore: 24, reportMissed: true }), null);
  assert.equal(parseWeeklyDeadline(null), null);
});

test('a plan sends its own deadline, null for the company default, or nothing to keep what it had', () => {
  assert.deepEqual(parsePlanDeadline(undefined), { deadline: undefined });
  assert.deepEqual(parsePlanDeadline(null), { deadline: null });
  assert.deepEqual(parsePlanDeadline({ daysToComplete: 3, reminderHoursBefore: 12, reportMissed: false }), { deadline: { daysToComplete: 3, reminderHoursBefore: 12, reportMissed: false } });
  assert.equal(parsePlanDeadline({ daysToComplete: -1, reminderHoursBefore: 12, reportMissed: false }), null);
});

test('a plan without its own deadline uses the company default, and a company without one uses 6 days, 24 hours, report on', () => {
  assert.deepEqual(DEFAULT_WEEKLY_DEADLINE, { daysToComplete: 6, reminderHoursBefore: 24, reportMissed: true });
  assert.deepEqual(companyDeadline({}), DEFAULT_WEEKLY_DEADLINE);
  const company = { weeklyDeadline: { daysToComplete: 4, reminderHoursBefore: 0, reportMissed: false } };
  const own = { daysToComplete: 2, reminderHoursBefore: 6, reportMissed: true };
  const organization = { ...company, weeklyPlan: plan(''), weeklyPlans: [plan('dept:a', own), plan('dept:b', null)] };
  assert.deepEqual(deadlineFor(organization, 'dept:a'), own);
  assert.deepEqual(deadlineFor(organization, 'dept:b'), company.weeklyDeadline);
  assert.deepEqual(deadlineFor(organization, ''), company.weeklyDeadline);
  assert.deepEqual(deadlineFor({}, 'dept:c'), DEFAULT_WEEKLY_DEADLINE);
  assert.equal(ownDeadline(organization, 'dept:b'), null);
  assert.deepEqual(ownDeadline(organization, 'dept:a'), own);
});

test('the deadline falls on the same Israel wall hour, days after publishing, and 0 days means no deadline', () => {
  const sunday = at('2026-12-13T06:03:00Z');
  assert.equal(weeklyDueAt(sunday, 6)?.toISOString(), '2026-12-19T06:00:00.000Z');
  assert.equal(weeklyDueAt(sunday, 1)?.toISOString(), '2026-12-14T06:00:00.000Z');
  assert.equal(weeklyDueAt(sunday, 0), null);
  assert.equal(weeklyDueAt(at('2026-03-22T06:00:00Z'), 6)?.toISOString(), '2026-03-28T05:00:00.000Z');
});

test('a published week gets its deadline, a reminder a day before, and remembers whether to report', () => {
  const sunday = at('2026-12-13T06:00:00Z');
  assert.deepEqual(publishedDeadline(DEFAULT_WEEKLY_DEADLINE, sunday, true), { dueAt: at('2026-12-19T06:00:00Z'), reportMissed: true, remindAt: at('2026-12-18T06:00:00Z') });
  assert.deepEqual(publishedDeadline(DEFAULT_WEEKLY_DEADLINE, sunday, false), { dueAt: at('2026-12-19T06:00:00Z'), reportMissed: true });
  assert.deepEqual(publishedDeadline({ daysToComplete: 6, reminderHoursBefore: 0, reportMissed: false }, sunday, true), { dueAt: at('2026-12-19T06:00:00Z'), reportMissed: false });
  assert.deepEqual(publishedDeadline({ daysToComplete: 0, reminderHoursBefore: 24, reportMissed: true }, sunday, true), {});
});

test('no reminder when it would go out at publishing, or only after the deadline because of quiet hours', () => {
  const sunday = at('2026-12-13T06:03:00Z');
  assert.equal(publishedDeadline({ daysToComplete: 1, reminderHoursBefore: 24, reportMissed: true }, sunday, true).remindAt, undefined);
  assert.equal(publishedDeadline({ daysToComplete: 6, reminderHoursBefore: 12, reportMissed: true }, sunday, true).remindAt, undefined);
  const lateMorning = at('2026-12-13T08:00:00Z');
  assert.equal(publishedDeadline({ daysToComplete: 1, reminderHoursBefore: 3, reportMissed: true }, lateMorning, true).remindAt?.toISOString(), '2026-12-14T06:00:00.000Z');
  assert.equal(publishedDeadline({ daysToComplete: 1, reminderHoursBefore: 2, reportMissed: true }, at('2026-12-13T06:00:00Z'), true).remindAt, undefined);
});

test('after the deadline only a worker who started before it may go on, and only during the grace period', () => {
  const dueAt = at('2026-12-19T06:00:00Z');
  assert.equal(weeklyOpenFor(null, null, at('2030-01-01T00:00:00Z')), true);
  assert.equal(weeklyOpenFor(dueAt, null, at('2026-12-19T05:59:00Z')), true);
  assert.equal(weeklyOpenFor(dueAt, null, dueAt), false);
  assert.equal(weeklyOpenFor(dueAt, at('2026-12-19T05:30:00Z'), at('2026-12-19T07:00:00Z')), true);
  assert.equal(weeklyOpenFor(dueAt, at('2026-12-19T05:30:00Z'), new Date(dueAt.getTime() + WEEKLY_FINISH_GRACE_MS)), false);
  assert.equal(weeklyOpenFor(dueAt, at('2026-12-19T06:30:00Z'), at('2026-12-19T06:45:00Z')), false);
  assert.equal(closingCutoff(at('2026-12-19T08:00:00Z')).getTime(), at('2026-12-19T08:00:00Z').getTime() - WEEKLY_FINISH_GRACE_MS);
  assert.equal(WEEKLY_FINISH_GRACE_MS, 2 * HOUR_MS);
});

test('the timeline shows the deadline, and once it passed how many missed it', () => {
  const dueAt = at('2026-12-19T06:00:00Z');
  const before = at('2026-12-18T06:00:00Z');
  const after = at('2026-12-20T06:00:00Z');
  assert.deepEqual(weekDeadlineView({ status: 'failed', dueAt }, 0, 10, after), { dueAt: null, closed: false, missed: null, reminded: null, reported: false });
  assert.deepEqual(weekDeadlineView({ status: 'published' }, 3, 10, after), { dueAt: null, closed: false, missed: null, reminded: null, reported: false });
  assert.deepEqual(weekDeadlineView({ status: 'published', dueAt, reminderSentAt: before, reminded: 4 }, 3, 10, before), { dueAt, closed: false, missed: null, reminded: 4, reported: false });
  assert.deepEqual(weekDeadlineView({ status: 'published', dueAt }, 3, 10, after), { dueAt, closed: true, missed: 7, reminded: null, reported: false });
  assert.deepEqual(weekDeadlineView({ status: 'published', dueAt, missed: 5, reportedAt: after }, 3, 10, after), { dueAt, closed: true, missed: 5, reminded: null, reported: true });
  assert.equal(weekDeadlineView({ status: 'published', dueAt }, 12, 10, after).missed, 0);
});

test('starting a closed week is refused with its own status', () => {
  assert.equal(weeklyStartStatus('closed'), 410);
  assert.equal(weeklyStartStatus('already_done'), 409);
  assert.equal(weeklyStartStatus('not_found'), 404);
});

test('the missed list leaves out whoever did it, sorted by unit and then name', () => {
  const ids = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
  const workers = [
    { _id: ids[0], name: 'תמר', unit: 'אתר ב' },
    { _id: ids[1], name: 'אבי', unit: 'אתר ב' },
    { _id: ids[2], name: 'דנה', unit: 'אתר א' },
    { _id: ids[3], name: 'יוסי', unit: null },
  ];
  const missed = missedList(workers, new Set([String(ids[2])]), (worker) => worker.unit);
  assert.deepEqual(missed, [{ name: 'יוסי', unit: null }, { name: 'אבי', unit: 'אתר ב' }, { name: 'תמר', unit: 'אתר ב' }]);
});

test('the reminder says until when, in the worker language, by email and SMS', () => {
  const dueAt = at('2026-12-19T06:00:00Z');
  const he = weeklyReminderMessage({ language: 'he', workerName: 'דנה', organization: 'אופק', activityName: 'בטיחות בגובה', dueAt, url: 'https://x.test/my' });
  assert.equal(he.dir, 'rtl');
  assert.match(he.subject, /^תזכורת: "בטיחות בגובה" פתוחה עד /);
  assert.match(he.subject, /08:00/);
  assert.match(he.text, /היי דנה,/);
  assert.match(he.sms, /https:\/\/x\.test\/my$/);
  const en = weeklyReminderMessage({ language: 'en', workerName: 'Dana', organization: 'Ofek', activityName: 'Safety', dueAt, url: 'https://x.test/my' });
  assert.equal(en.dir, 'ltr');
  assert.match(en.subject, /^Reminder: "Safety" is open until /);
  assert.match(en.text, /After that it closes\./);
  for (const message of [he, en]) assert.doesNotMatch(`${message.subject}${message.text}${message.sms}`, /[\u2013\u2014\u05BE]/);
});

test('the summary to the contact lists who did not do it, how many did, in the company email language', () => {
  const base = { organization: 'אופק', unit: 'אתר א - חשמל', activityName: 'בטיחות', dueAt: at('2026-12-19T06:00:00Z'), done: 8, total: 10, url: 'https://x.test/r' };
  const missed = [{ name: 'אבי', unit: 'אתר א - חשמל' }, { name: 'יוסי', unit: null }];
  const he = weeklyMissedMessage({ ...base, language: 'he', missed });
  assert.equal(he.subject, '2 עובדים לא עשו את הפעילות השבועית: אופק, אתר א - חשמל');
  assert.match(he.text, /8 מתוך 10 עובדים עשו אותה/);
  assert.match(he.text, /- אבי \(אתר א - חשמל\)/);
  assert.match(he.text, /- יוסי\n|- יוסי$/m);
  assert.equal(weeklyMissedMessage({ ...base, language: 'he', missed: missed.slice(0, 1) }).subject, 'עובד אחד לא עשה את הפעילות השבועית: אופק, אתר א - חשמל');
  const en = weeklyMissedMessage({ ...base, unit: null, language: 'en', missed });
  assert.equal(en.subject, '2 workers did not do the weekly activity: אופק');
  assert.match(en.text, /8 of 10 workers did it\. These workers did not:/);
  assert.equal(en.dir, 'ltr');
  const many = Array.from({ length: MISSED_LISTED + 3 }, (_, index) => ({ name: `w${index}`, unit: null }));
  const long = weeklyMissedMessage({ ...base, language: 'he', missed: many });
  assert.match(long.text, /ועוד 3\./);
  assert.doesNotMatch(long.text, new RegExp(`w${MISSED_LISTED}\\b`));
});

test('the reminder goes to the same address the new-activity message uses', () => {
  assert.equal(workerEmailOf({ email: 'a@x.com', username: 'b@x.com' }), 'a@x.com');
  assert.equal(workerEmailOf({ username: 'b@x.com' }), 'b@x.com');
  assert.equal(workerEmailOf({ username: '0541234567', phone: '0541234567' }), undefined);
});
