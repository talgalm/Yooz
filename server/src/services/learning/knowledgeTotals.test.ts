import test from 'node:test';
import assert from 'node:assert/strict';
import { retestTotals } from './knowledgeStore';

test('the retest pass rate counts only retests that were taken', () => {
  const processes = [
    { status: 'passed' as const },
    { status: 'passed' as const, kind: 'remedial' },
    { status: 'failed_again' as const },
    { status: 'no_response' as const },
    { status: 'retest_sent' as const },
    { status: 'passed_first' as const },
    { status: 'passed' as const, kind: 'refresh' },
  ];
  assert.deepEqual(retestTotals(processes, null), { taken: 3, passed: 2 });
});

test('a time window keeps only retests that closed inside it', () => {
  const since = new Date('2026-12-01T00:00:00Z');
  const processes = [
    { status: 'passed' as const, closedAt: new Date('2026-12-10T00:00:00Z') },
    { status: 'failed_again' as const, closedAt: new Date('2026-11-20T00:00:00Z') },
    { status: 'passed' as const },
  ];
  assert.deepEqual(retestTotals(processes, since), { taken: 1, passed: 1 });
});
