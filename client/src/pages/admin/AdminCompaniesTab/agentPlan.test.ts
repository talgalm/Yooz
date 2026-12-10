import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agentPlan } from './agentPlan';
import type { UpcomingWeek, WeekPrep } from './weeklyApi';

const panels = { title: 'Panels', topics: ['Lockout', 'No voltage', 'Working alone'], createdAt: '2026-10-01T00:00:00Z' };
const fire = { title: 'Fire', topics: ['Extinguisher', 'Evacuation'], createdAt: '2026-11-01T00:00:00Z' };

function week(slot: string, topic: string, status?: WeekPrep['status']): UpcomingWeek {
  return { slot, publishAt: null, topic, skipped: false, ...(status && { prep: { status, error: null, requestId: null } }) };
}

test('each planned week says which file it came from and why, starting from the oldest file', () => {
  const plan = agentPlan([fire, panels], [
    week('w1', 'Lockout', 'ready'),
    week('w2', 'Extinguisher', 'building'),
    week('w3', 'No voltage', 'queued'),
    week('w4', 'Working alone', 'queued'),
    week('w5', 'A topic someone typed', 'failed'),
    week('w6', ''),
  ]);
  assert.deepEqual(plan.files.map((f) => f.title), ['Panels', 'Fire']);
  assert.deepEqual(Object.entries(plan.decisions).map(([slot, d]) => `${slot}:${d.file ?? '-'}:${d.reason}`), [
    'w1:Panels:oldest',
    'w2:Fire:turn',
    'w3:Panels:turn',
    'w4:Panels:next',
    'w5:-:manual',
  ]);
  assert.deepEqual(plan.files.map((f) => [f.topics, f.weeks]), [[3, 3], [2, 1]]);
  assert.deepEqual(plan.built, { ready: 1, total: 5, failed: 1, working: true });
  assert.equal(plan.topicWeeks.length, 5);
});

test('a single file never claims to be the oldest, and a file without topics stands for its title', () => {
  const memo = { title: 'Site memo', topics: [], createdAt: '2026-11-05T00:00:00Z' };
  const plan = agentPlan([memo], [week('w1', 'Site memo', 'ready'), { ...week('w2', 'Skipped topic'), skipped: true }]);
  assert.deepEqual(plan.decisions, { w1: { file: 'Site memo', reason: 'first' } });
  assert.deepEqual(plan.files, [{ title: 'Site memo', topics: 1, weeks: 1 }]);
  assert.deepEqual(plan.built, { ready: 1, total: 1, failed: 0, working: false });
});
