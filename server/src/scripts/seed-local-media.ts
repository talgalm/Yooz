import mongoose from 'mongoose';
import { LOCAL_MEDIA_DIR, MONGODB_URI, USE_LOCAL_MEDIA } from '../config';
import { createLocalMediaStore } from '../services/localMediaStore';
import { MACHINE_FOLDERS, ROOT_FOLDER } from '../utils/mediaFolders';
import { mediaKeyFromUrl, resourceTypeOf } from '../utils/mediaKeys';

const SOURCE_CDN_URL = (process.env.MEDIA_SOURCE_CDN_URL || 'https://d2gtmltd2d5ols.cloudfront.net').replace(/\/+$/, '');
const SCANNED_COLLECTIONS = ['games', 'stations', 'missions', 'themes', 'library_items', 'activities'];
const DOCS_PER_COLLECTION = 500;
const DEFAULT_IMAGE_COUNT = 40;
const GAME_BACKGROUND_SAMPLES = 8;
const GAME_BACKGROUNDS_FOLDER = `${ROOT_FOLDER}/game-backgrounds`;

const imageCount = Number(process.argv[2]) || DEFAULT_IMAGE_COUNT;

function isLibraryImage(key: string): boolean {
  const [root, firstFolder] = key.split('/');
  return root === ROOT_FOLDER && !MACHINE_FOLDERS.includes(firstFolder) && resourceTypeOf(key) === 'image';
}

async function collectImageKeys(): Promise<string[]> {
  const db = mongoose.connection.db;
  if (!db) throw new Error('No database connection');
  const urlPattern = new RegExp(`${SOURCE_CDN_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/[^"'\\s)]+`, 'g');
  const keys = new Set<string>();
  for (const name of SCANNED_COLLECTIONS) {
    const docs = await db.collection(name).find({}).sort({ _id: -1 }).limit(DOCS_PER_COLLECTION).toArray();
    for (const url of JSON.stringify(docs).match(urlPattern) ?? []) {
      const key = mediaKeyFromUrl(url, SOURCE_CDN_URL);
      if (key && isLibraryImage(key)) keys.add(key);
    }
  }
  return [...keys];
}

async function main() {
  if (!USE_LOCAL_MEDIA) {
    console.error('MEDIA_BUCKET is set (or NODE_ENV=production): the local media store is off, nothing to seed.');
    process.exit(1);
  }
  const store = createLocalMediaStore(LOCAL_MEDIA_DIR);

  await mongoose.connect(MONGODB_URI);
  const keys = (await collectImageKeys()).slice(0, imageCount);
  await mongoose.disconnect();
  console.log(`Found ${keys.length} library images referenced in the database; downloading from ${SOURCE_CDN_URL}`);

  const downloaded: string[] = [];
  for (const key of keys) {
    if (await store.exists(key)) {
      downloaded.push(key);
      continue;
    }
    const res = await fetch(`${SOURCE_CDN_URL}/${key.split('/').map(encodeURIComponent).join('/')}`);
    if (!res.ok) {
      console.warn(`  skip ${key} (${res.status})`);
      continue;
    }
    await store.put(key, Buffer.from(await res.arrayBuffer()));
    downloaded.push(key);
    console.log(`  ${key}`);
  }

  await store.put(`${GAME_BACKGROUNDS_FOLDER}/.folder`, Buffer.alloc(0));
  for (const key of downloaded.slice(0, GAME_BACKGROUND_SAMPLES)) {
    await store.copy(key, `${GAME_BACKGROUNDS_FOLDER}/${key.slice(key.lastIndexOf('/') + 1)}`);
  }

  console.log(`Done: ${downloaded.length} images in ${LOCAL_MEDIA_DIR}, ${Math.min(downloaded.length, GAME_BACKGROUND_SAMPLES)} of them also in ${GAME_BACKGROUNDS_FOLDER}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
