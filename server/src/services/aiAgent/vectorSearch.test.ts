import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepTop, topBySimilarity } from './vectorSearch';

test('the scan without an index keeps only the best passages, however many it reads', () => {
  const top: { id: number; score: number }[] = [];
  const scores = Array.from({ length: 20_000 }, (_, i) => ({ id: i, score: ((i * 7919) % 20_000) / 20_000 }));
  for (const item of scores) keepTop(top, item, 3);
  assert.deepEqual(top.map((item) => item.score), [19_999 / 20_000, 19_998 / 20_000, 19_997 / 20_000]);
  const none: { score: number }[] = [];
  keepTop(none, { score: 1 }, 0);
  assert.deepEqual(none, []);
});

test('a passage far down the bank is found by the scan', () => {
  const rows = Array.from({ length: 7000 }, (_, i) => ({ id: i, embedding: i === 6999 ? [1, 0] : [0, 1] }));
  assert.equal(topBySimilarity([1, 0], rows, 1)[0].id, 6999);
});
