import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportableEmployee, retestLeftovers } from './workerRecords';

test('a worker export leaves out passwords, reset tokens and the login link', () => {
  const exported = exportableEmployee({ name: 'Dana', email: 'dana@a.co.il', accessToken: 'secret', passwordHash: 'hash', resetTokenHash: 'reset', tokenVersion: 3 });
  assert.deepEqual(exported, { name: 'Dana', email: 'dana@a.co.il' });
});

test('every personal retest a worker got, in every round, is found for deletion', () => {
  const leftovers = retestLeftovers([
    {
      retest: { activityId: 'a1', gameId: 'g1', stationIds: ['s1'], questions: [] },
      rounds: [{ round: 1, topics: [], retest: { activityId: 'a0', gameIds: ['g0', 'g00'], stationIds: ['s0'] }, outcome: 'failed', closedAt: new Date() }],
    },
    { retest: { gameIds: ['g2'], questions: [] }, rounds: [] },
  ]);
  assert.deepEqual(leftovers, { activityIds: ['a1', 'a0'], gameIds: ['g1', 'g0', 'g00', 'g2'], stationIds: ['s1', 's0'] });
});
