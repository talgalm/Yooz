import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { createLocalMediaStore } from './localMediaStore';

async function freshStore() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'local-media-'));
  return createLocalMediaStore(root);
}

test('lists one folder level like S3 with a delimiter', async () => {
  const store = await freshStore();
  await store.put('yooz/a.jpg', Buffer.from('a'));
  await store.put('yooz/game-backgrounds/b.jpg', Buffer.from('bb'));
  await store.put('yooz/game-backgrounds/.folder', Buffer.alloc(0));

  const top = await store.list('yooz/', '/');
  assert.deepStrictEqual(top.objects.map((o) => o.key), ['yooz/a.jpg']);
  assert.deepStrictEqual(top.folders, ['yooz/game-backgrounds/']);

  const all = await store.list('yooz/');
  assert.strictEqual(all.objects.length, 3);
  assert.strictEqual(all.objects.find((o) => o.key.endsWith('b.jpg'))?.bytes, 2);
});

test('copies, removes and reports existence', async () => {
  const store = await freshStore();
  await store.put('yooz/x.png', Buffer.from('x'));
  await store.copy('yooz/x.png', 'yooz/moved/x.png');
  await store.remove(['yooz/x.png']);
  assert.strictEqual(await store.exists('yooz/x.png'), false);
  assert.strictEqual(await store.exists('yooz/moved/x.png'), true);
});

test('an empty store lists nothing', async () => {
  const store = await freshStore();
  assert.deepStrictEqual(await store.list('yooz/', '/'), { objects: [], folders: [] });
});

test('refuses keys that escape the store', async () => {
  const store = await freshStore();
  assert.throws(() => store.pathOf('../outside.jpg'));
  assert.throws(() => store.pathOf('yooz/../../outside.jpg'));
});
