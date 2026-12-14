import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limitedRunner } from './limitedRunner';

test('limitedRunner runs up to the limit at once and starts the rest as slots free up', async () => {
  const run = limitedRunner(2);
  let active = 0;
  let most = 0;
  const finished: number[] = [];
  const done = Array.from({ length: 5 }, (_, index) => new Promise<void>((resolve) => {
    run(async () => {
      active += 1;
      most = Math.max(most, active);
      await new Promise((wait) => setTimeout(wait, 5));
      active -= 1;
      finished.push(index);
      resolve();
      if (index === 0) throw new Error('a failed job frees its slot too');
    });
  }));
  await Promise.all(done);
  await new Promise((wait) => setTimeout(wait, 5));
  assert.equal(most, 2);
  assert.deepEqual([...finished].sort(), [0, 1, 2, 3, 4]);
});
