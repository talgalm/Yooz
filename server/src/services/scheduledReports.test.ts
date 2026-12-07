import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeReportsSnapshot, nextScheduledSend, sameIsraelHour, scheduleSkipReason } from './scheduledReports';
import type { ExportReport } from '../utils/analyticsExcelExport';

function report(overrides: Partial<ExportReport>): ExportReport {
  return { participantName: 'Dana', completionStatus: 'completed', data: { totalScore: 80 }, ...overrides };
}

test('computeReportsSnapshot is stable for unchanged data and changes when data changes', () => {
  const reports = [report({ participantName: 'Dana' }), report({ participantName: 'Noa', data: { totalScore: 60 } })];
  const again = [report({ participantName: 'Dana' }), report({ participantName: 'Noa', data: { totalScore: 60 } })];
  assert.equal(computeReportsSnapshot(reports), computeReportsSnapshot(again));

  const scoreChanged = [report({ participantName: 'Dana' }), report({ participantName: 'Noa', data: { totalScore: 61 } })];
  assert.notEqual(computeReportsSnapshot(reports), computeReportsSnapshot(scoreChanged));

  const newParticipant = [...reports, report({ participantName: 'Yossi' })];
  assert.notEqual(computeReportsSnapshot(reports), computeReportsSnapshot(newParticipant));
});

test('computeReportsSnapshot does not depend on report order', () => {
  const a = [report({ participantName: 'Dana' }), report({ participantName: 'Noa' })];
  const b = [report({ participantName: 'Noa' }), report({ participantName: 'Dana' })];
  assert.equal(computeReportsSnapshot(a), computeReportsSnapshot(b));
});

test('sameIsraelHour: two instants minutes apart in the same hour are the same hour', () => {
  assert.equal(
    sameIsraelHour(new Date('2026-09-23T06:05:00Z'), new Date('2026-09-23T06:55:00Z')),
    true,
  );
});

test('sameIsraelHour: same hour-of-day on a different Israel day is not the same hour', () => {
  assert.equal(
    sameIsraelHour(new Date('2026-09-22T06:05:00Z'), new Date('2026-09-23T06:05:00Z')),
    false,
  );
});

test('sameIsraelHour: same day, different hour is not the same hour', () => {
  assert.equal(
    sameIsraelHour(new Date('2026-09-23T06:05:00Z'), new Date('2026-09-23T07:05:00Z')),
    false,
  );
});

const everyThreeDays = { frequency: 'interval' as const, intervalDays: 3, scheduleHour: 8 };

test('every 3 days: the report waits three Israel days from the last one, then goes at its hour', () => {
  const settings = { ...everyThreeDays, lastSentAt: new Date('2026-11-26T06:00:00Z') };
  assert.notEqual(scheduleSkipReason(settings, new Date('2026-11-28T06:00:00Z')), null);
  assert.equal(scheduleSkipReason(settings, new Date('2026-11-29T06:00:00Z')), null);
  assert.notEqual(scheduleSkipReason(settings, new Date('2026-11-29T07:00:00Z')), null);
});

test('every 3 days: a report never sent goes at the next send hour', () => {
  assert.equal(scheduleSkipReason(everyThreeDays, new Date('2026-11-29T06:00:00Z')), null);
  assert.deepEqual(nextScheduledSend(everyThreeDays, new Date('2026-11-29T05:30:00Z')), new Date('2026-11-29T06:00:00Z'));
});

test('every 3 days: a manual send in the afternoon counts as that day', () => {
  const settings = { ...everyThreeDays, lastSentAt: new Date('2026-11-26T13:00:00Z') };
  assert.deepEqual(nextScheduledSend(settings, new Date('2026-11-26T13:30:00Z')), new Date('2026-11-29T06:00:00Z'));
});

test('the next send of a daily and a weekly report', () => {
  const now = new Date('2026-11-29T07:30:00Z');
  assert.deepEqual(nextScheduledSend({ frequency: 'daily', scheduleHour: 8 }, now), new Date('2026-11-30T06:00:00Z'));
  assert.deepEqual(nextScheduledSend({ frequency: 'weekly', dayOfWeek: 0, scheduleHour: 8 }, now), new Date('2026-12-06T06:00:00Z'));
});
