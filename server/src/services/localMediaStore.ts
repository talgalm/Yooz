import fs from 'fs/promises';
import path from 'path';

export interface LocalListedObject {
  key: string;
  bytes: number;
  lastModified: Date;
}

export interface LocalMediaStore {
  pathOf(key: string): string;
  put(key: string, body: Buffer): Promise<void>;
  exists(key: string): Promise<boolean>;
  list(prefix: string, delimiter?: string): Promise<{ objects: LocalListedObject[]; folders: string[] }>;
  remove(keys: string[]): Promise<void>;
  copy(fromKey: string, toKey: string): Promise<void>;
}

async function walk(root: string, dir: string): Promise<LocalListedObject[]> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return walk(root, full);
      if (!entry.isFile()) return [];
      const stat = await fs.stat(full);
      return [{ key: path.relative(root, full).split(path.sep).join('/'), bytes: stat.size, lastModified: stat.mtime }];
    }),
  );
  return nested.flat();
}

export function createLocalMediaStore(root: string): LocalMediaStore {
  const base = path.resolve(root);

  const pathOf = (key: string): string => {
    const full = path.resolve(base, ...key.split('/'));
    if (!full.startsWith(`${base}${path.sep}`)) throw new Error(`Media key outside the local store: ${key}`);
    return full;
  };

  return {
    pathOf,
    async put(key, body) {
      const target = pathOf(key);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, body);
    },
    async exists(key) {
      try {
        return (await fs.stat(pathOf(key))).isFile();
      } catch {
        return false;
      }
    },
    async list(prefix, delimiter) {
      const all = (await walk(base, base)).filter((o) => o.key.startsWith(prefix));
      if (!delimiter) return { objects: all, folders: [] };
      const objects: LocalListedObject[] = [];
      const folders = new Set<string>();
      for (const o of all) {
        const cut = o.key.indexOf(delimiter, prefix.length);
        if (cut === -1) objects.push(o);
        else folders.add(o.key.slice(0, cut + delimiter.length));
      }
      return { objects, folders: [...folders].sort() };
    },
    async remove(keys) {
      await Promise.all(keys.map((key) => fs.rm(pathOf(key), { force: true })));
    },
    async copy(fromKey, toKey) {
      const target = pathOf(toKey);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.copyFile(pathOf(fromKey), target);
    },
  };
}
