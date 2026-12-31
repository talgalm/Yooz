import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settleWithin } from './settleWithin';

const SOON_MS = 20;
const LATE_MS = 5000;

async function millisecondsOf(work: Promise<unknown>): Promise<number> {
  const startedAt = Date.now();
  await work;
  return Date.now() - startedAt;
}

test('work that never ends stops holding up what comes after it', async () => {
  const waited = await millisecondsOf(settleWithin(new Promise(() => undefined), SOON_MS));
  assert.ok(waited < LATE_MS);
});

test('work that ends, well or badly, is not waited on any longer', async () => {
  assert.ok((await millisecondsOf(settleWithin(Promise.resolve(), LATE_MS))) < LATE_MS / 2);
  assert.ok((await millisecondsOf(settleWithin(Promise.reject(new Error('ended')), LATE_MS))) < LATE_MS / 2);
});
