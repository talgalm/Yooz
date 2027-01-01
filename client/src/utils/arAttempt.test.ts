import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArAttempt } from './arAttempt';

test('an attempt survives a page reload with the coins already collected', () => {
  const attempt = { status: 'running', progress: { collected: 4, elapsedSeconds: 31.5, riddle: 'right' } };
  assert.deepEqual(parseArAttempt(JSON.stringify(attempt)), attempt);
});

test('an attempt stored before progress was kept still counts as an attempt', () => {
  assert.deepEqual(parseArAttempt('running'), { status: 'running', progress: null });
  assert.deepEqual(parseArAttempt('left'), { status: 'left', progress: null });
});

test('broken or empty progress starts a fresh hunt', () => {
  assert.equal(parseArAttempt(null), null);
  assert.equal(parseArAttempt('{oops'), null);
  assert.equal(parseArAttempt('{"status":"done"}'), null);
  assert.equal(parseArAttempt('{"status":"left","progress":{"collected":0,"elapsedSeconds":9}}')?.progress, null);
  assert.equal(parseArAttempt('{"status":"left","progress":{"collected":2}}')?.progress, null);
  assert.equal(parseArAttempt('{"status":"left","progress":{"collected":2,"elapsedSeconds":9,"riddle":"x"}}')?.progress?.riddle, 'open');
});
