
import { DB_NAME as JOBS_DB_NAME } from './collageJobStorage';

export interface StoredCollagePart {
  partIndex: number;
  photos: { blob: Blob; isVideo?: boolean }[];
}

const DB_NAME = 'yooz_collage_split';
const STORE = 'parts';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function makeKey(activityCode: string, splitGroupId: string): string {
  return `${activityCode}::${splitGroupId}`;
}

async function read<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

async function write(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
      tx.objectStore(STORE).put(value, key);
    });
  } finally {
    db.close();
  }
}

type AsBytes<P extends { blob: Blob }> = Omit<P, 'blob'> & { bytes: ArrayBuffer; type: string };

async function photoAsBytes<P extends { blob: Blob }>({ blob, ...rest }: P): Promise<AsBytes<P>> {
  return { ...rest, bytes: await blob.arrayBuffer(), type: blob.type };
}

function photoAsBlob<P extends { blob: Blob }>(kept: P | AsBytes<P>): P {
  if (!('bytes' in kept)) return kept as P;
  const { bytes, type, ...rest } = kept as AsBytes<P>;
  return { ...rest, blob: new Blob([bytes], { type }) } as unknown as P;
}

export async function saveCollagePart(
  activityCode: string,
  splitGroupId: string,
  part: StoredCollagePart,
): Promise<void> {
  const key = makeKey(activityCode, splitGroupId);
  const otherParts = (await loadCollageParts(activityCode, splitGroupId)).filter((p) => p.partIndex !== part.partIndex);
  const next = [...otherParts, part].sort((a, b) => a.partIndex - b.partIndex);
  try {
    await write(key, next);
  } catch {
    await write(key, await Promise.all(next.map(async (p) => ({
      ...p,
      photos: await Promise.all(p.photos.map(photoAsBytes)),
    }))));
  }
}

export async function loadCollageParts(
  activityCode: string,
  splitGroupId: string,
): Promise<StoredCollagePart[]> {
  const kept = (await read<StoredCollagePart[]>(makeKey(activityCode, splitGroupId))) ?? [];
  return kept
    .map((part) => ({ ...part, photos: part.photos.map(photoAsBlob) }))
    .sort((a, b) => a.partIndex - b.partIndex);
}

export interface CollageDraftPhoto {
  missionIndex: number;
  blob: Blob;
  isVideo?: boolean;
}

const draftKey = (activityCode: string, key: string) => `draft::${activityCode}::${key}`;

export async function saveCollageDraft(activityCode: string, key: string, photos: CollageDraftPhoto[]): Promise<void> {
  try {
    await write(draftKey(activityCode, key), photos);
  } catch {
    await write(draftKey(activityCode, key), await Promise.all(photos.map(photoAsBytes)));
  }
}

export async function loadCollageDraft(activityCode: string, key: string): Promise<CollageDraftPhoto[]> {
  return ((await read<CollageDraftPhoto[]>(draftKey(activityCode, key))) ?? []).map(photoAsBlob);
}

export async function clearCollageDraft(activityCode: string, key: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(draftKey(activityCode, key));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

const skipKey = (activityCode: string, splitGroupId: string) =>
  `yooz_collage_skip::${activityCode}::${splitGroupId}`;

export function markCollageSkipped(activityCode: string, splitGroupId: string): void {
  try { sessionStorage.setItem(skipKey(activityCode, splitGroupId), '1'); } catch { }
}

export function isCollageSkipped(activityCode: string, splitGroupId: string): boolean {
  try { return sessionStorage.getItem(skipKey(activityCode, splitGroupId)) === '1'; } catch { return false; }
}

export function clearCollageSkipped(activityCode: string, splitGroupId: string): void {
  try { sessionStorage.removeItem(skipKey(activityCode, splitGroupId)); } catch { }
}

export async function clearCollageParts(
  activityCode: string,
  splitGroupId: string,
): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(makeKey(activityCode, splitGroupId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function hasAnyCollagePhotos(activityCode: string): Promise<boolean> {
  try {
    const db = await openDb();
    const prefix = `${activityCode}::`;
    const result = await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) { resolve(false); return; }
        const key = String(cursor.key);
        if (key.startsWith(prefix)) {
          const parts = cursor.value as StoredCollagePart[] | undefined;
          if (parts && parts.some((p) => p.photos && p.photos.length > 0)) {
            resolve(true);
            return;
          }
        }
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return false;
  }
}

export function deleteCollageDatabases(): void {
  try {
    indexedDB.deleteDatabase(DB_NAME);
    indexedDB.deleteDatabase(JOBS_DB_NAME);
  } catch {
  }
}
