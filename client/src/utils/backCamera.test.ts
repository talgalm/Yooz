import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameraRetryMs, errorNameOf, hasLivePicture } from './backCamera';

test('a camera another program still holds is asked for again, a few times', () => {
  const waits = [0, 1, 2, 3].map((attempt) => cameraRetryMs('NotReadableError', attempt, false));
  assert.ok(waits.every((wait) => wait !== null && wait > 0));
  assert.equal(cameraRetryMs('NotReadableError', 4, false), null);
});

test('a refused or missing camera is not asked for again', () => {
  assert.equal(cameraRetryMs('NotAllowedError', 0, true), null);
  assert.equal(cameraRetryMs('NotFoundError', 0, false), null);
  assert.equal(cameraRetryMs('', 0, false), null);
});

test('a camera that worked a moment ago is asked for again even when the phone says it is gone', () => {
  assert.ok(cameraRetryMs('NotFoundError', 0, true));
});

test('the error name survives values that are not errors', () => {
  assert.equal(errorNameOf(new DOMException('busy', 'NotReadableError')), 'NotReadableError');
  assert.equal(errorNameOf('boom'), '');
});

test('a stream whose tracks ended has no live picture', () => {
  const streamOf = (...states: string[]) => ({ getVideoTracks: () => states.map((readyState) => ({ readyState })) }) as unknown as MediaStream;
  assert.equal(hasLivePicture(streamOf('live')), true);
  assert.equal(hasLivePicture(streamOf('ended')), false);
  assert.equal(hasLivePicture(null), false);
});
