import test from 'node:test';
import assert from 'node:assert/strict';
import { markBackFromPhoto, markLeftForPhoto, phoneClosesPageForCamera, photoLostWhileAway } from './stationCamera';

function memoryStore() {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => { kept.set(key, value); },
    removeItem: (key: string) => { kept.delete(key); },
  };
}

test('a page that loads again while the phone camera is open knows the photo was lost', () => {
  const store = memoryStore();
  markLeftForPhoto(store, 'station-a', 1_000);
  assert.equal(photoLostWhileAway(store, 'station-a', 60_000), true);
  assert.equal(photoLostWhileAway(store, 'station-b', 60_000), false);
});

test('a page that stayed open while the camera was used lost nothing', () => {
  const store = memoryStore();
  markLeftForPhoto(store, 'station-a', 1_000);
  markBackFromPhoto(store);
  assert.equal(photoLostWhileAway(store, 'station-a', 2_000), false);
});

test('coming back much later is not reported as a lost photo', () => {
  const store = memoryStore();
  markLeftForPhoto(store, 'station-a', 0);
  assert.equal(photoLostWhileAway(store, 'station-a', 11 * 60_000), false);
});

test('blocked or broken storage never stops the station', () => {
  const broken = { getItem: () => '{', setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
  markLeftForPhoto(broken, 'station-a', 0);
  markBackFromPhoto(broken);
  assert.equal(photoLostWhileAway(broken, 'station-a', 0), false);
  assert.equal(photoLostWhileAway(null, 'station-a', 0), false);
});

test('only Android phones close the page for the camera app', () => {
  assert.equal(phoneClosesPageForCamera('Mozilla/5.0 (Linux; Android 14; SM-S901B) Chrome/140.0 Mobile'), true);
  assert.equal(phoneClosesPageForCamera('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) Safari/604.1'), false);
});
