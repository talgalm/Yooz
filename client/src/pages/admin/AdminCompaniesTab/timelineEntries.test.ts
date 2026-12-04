import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daysUntil } from './scheduleFormat';
import { timelineEntries } from './timelineEntries';
import type { PastWeek, UpcomingWeek } from './weeklyApi';

function past(id: string, slot: string): PastWeek {
  return { id, slot, extra: false, status: 'published', source: 'bank', topic: '', topics: [], documents: [], error: null, requestId: null, publishedAt: slot, notified: 0, activity: null, done: 0 };
}

function upcoming(slot: string): UpcomingWeek {
  return { slot, publishAt: null, topic: '', skipped: false };
}

test('the timeline runs from the oldest shown week, through today, to the coming weeks, alternating sides', () => {
  const newestFirst = [past('c', '2026-11-29T06:00:00Z'), past('b', '2026-11-22T06:00:00Z'), past('a', '2026-11-15T06:00:00Z')];
  const { entries, hiddenPast } = timelineEntries({ past: newestFirst, upcoming: [upcoming('2026-12-06T06:00:00Z'), upcoming('2026-12-13T06:00:00Z')] }, 2);
  assert.equal(hiddenPast, 1);
  assert.deepEqual(entries.map((e) => (e.kind === 'past' ? e.week.id : e.kind === 'upcoming' ? e.week.slot.slice(5, 10) : 'today')), ['b', 'c', 'today', '12-06', '12-13']);
  assert.deepEqual(entries.flatMap((e) => (e.kind === 'today' ? [] : [e.side])), ['start', 'end', 'start', 'end']);
  const first = entries.find((e) => e.kind === 'upcoming');
  assert.ok(first && first.kind === 'upcoming' && first.first);
});

test('nothing published and nothing planned gives an empty timeline, without a lonely today marker', () => {
  assert.deepEqual(timelineEntries({ past: [], upcoming: [] }, 4), { entries: [], hiddenPast: 0 });
});

test('days until counts Israel calendar days, not 24-hour blocks', () => {
  const lateTuesday = new Date('2026-12-01T21:30:00Z');
  assert.equal(daysUntil('2026-12-06T06:00:00Z', lateTuesday), 5);
  assert.equal(daysUntil('2026-12-02T06:00:00Z', lateTuesday), 1);
  assert.equal(daysUntil('2026-12-01T21:45:00Z', lateTuesday), 0);
});
