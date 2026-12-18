import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_RETRY_MS, retryDelay, worthRetrying } from './pollBackoff';

test('a network error or a server error is retried, a missing or forbidden request is not', () => {
  assert.equal(worthRetrying(new TypeError('Failed to fetch')), true);
  assert.equal(worthRetrying(Object.assign(new Error('x'), { status: 502 })), true);
  assert.equal(worthRetrying(Object.assign(new Error('x'), { status: 429 })), true);
  assert.equal(worthRetrying(Object.assign(new Error('not_found'), { status: 404 })), false);
  assert.equal(worthRetrying(Object.assign(new Error('x'), { status: 401 })), false);
});

test('a failed poll is retried, waiting twice as long after every failure in a row', () => {
  assert.deepEqual([1, 2, 3, 4].map((failures) => retryDelay(failures, 3000)), [3000, 6000, 12000, 24000]);
});

test('the wait between retries stops growing at a minute', () => {
  assert.equal(retryDelay(20, 3000), MAX_RETRY_MS);
  assert.equal(retryDelay(0, 2000), 2000);
});
