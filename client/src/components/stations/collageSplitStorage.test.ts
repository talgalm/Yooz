import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCollageDraft, loadCollageParts, saveCollageDraft, saveCollagePart } from './collageSplitStorage';

const holdsBlob = (value: unknown): boolean =>
  value instanceof Blob
  || (typeof value === 'object' && value !== null && !(value instanceof ArrayBuffer) && Object.values(value).some(holdsBlob));

function installIndexedDb({ keepsBlobs }: { keepsBlobs: boolean }) {
  const kept = new Map<string, unknown>();
  const db = {
    objectStoreNames: { contains: () => true },
    close: () => undefined,
    transaction: () => {
      const tx: Record<string, unknown> & { error: null } = { error: null };
      const fire = (name: string) => queueMicrotask(() => (tx[name] as (() => void) | undefined)?.());
      tx.objectStore = () => ({
        put: (value: unknown, key: string) => {
          if (!keepsBlobs && holdsBlob(value)) { fire('onerror'); return; }
          kept.set(key, value);
          fire('oncomplete');
        },
        get: (key: string) => {
          const req: { result: unknown; onsuccess?: () => void } = { result: kept.get(key) };
          queueMicrotask(() => req.onsuccess?.());
          return req;
        },
      });
      return tx;
    },
  };
  (globalThis as { indexedDB?: unknown }).indexedDB = {
    open: () => {
      const req: { result: unknown; onsuccess?: () => void } = { result: db };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  };
  return kept;
}

const photo = (text: string) => ({ blob: new Blob([text], { type: 'image/jpeg' }), isVideo: false });

for (const keepsBlobs of [true, false]) {
  const browser = keepsBlobs ? 'a regular browser' : 'a private window that refuses blobs';

  test(`collage parts come back as photos in ${browser}`, async () => {
    installIndexedDb({ keepsBlobs });
    await saveCollagePart('abc123', 'group', { partIndex: 1, photos: [photo('second')] });
    await saveCollagePart('abc123', 'group', { partIndex: 0, photos: [photo('first')] });
    const parts = await loadCollageParts('abc123', 'group');
    assert.deepEqual(parts.map((p) => p.partIndex), [0, 1]);
    assert.equal(await parts[0].photos[0].blob.text(), 'first');
    assert.equal(await parts[1].photos[0].blob.text(), 'second');
    assert.equal(parts[1].photos[0].blob.type, 'image/jpeg');
  });

  test(`a half-finished part comes back in ${browser}`, async () => {
    installIndexedDb({ keepsBlobs });
    await saveCollageDraft('abc123', 'group::0', [{ missionIndex: 2, ...photo('draft') }]);
    const [draft] = await loadCollageDraft('abc123', 'group::0');
    assert.equal(draft.missionIndex, 2);
    assert.equal(await draft.blob.text(), 'draft');
  });
}

test('a part taken again replaces the earlier one', async () => {
  installIndexedDb({ keepsBlobs: false });
  await saveCollagePart('abc123', 'group', { partIndex: 0, photos: [photo('old')] });
  await saveCollagePart('abc123', 'group', { partIndex: 0, photos: [photo('new')] });
  const parts = await loadCollageParts('abc123', 'group');
  assert.equal(parts.length, 1);
  assert.equal(await parts[0].photos[0].blob.text(), 'new');
});
