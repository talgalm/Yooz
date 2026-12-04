import test from 'node:test';
import assert from 'node:assert/strict';
import { outOfRiddleAttempts, readRiddleAttempts, riddleAttemptsKey, writeRiddleAttempts } from './riddleAttempts';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

test('a wrong guess is still counted after the page reloads', () => {
  const storage = memoryStorage();
  const key = riddleAttemptsKey('ABC123', 'station1', 'session1');
  writeRiddleAttempts(storage, key, 2);
  assert.equal(readRiddleAttempts(storage, key), 2);
});

test('each participant and station keeps its own count', () => {
  assert.notEqual(riddleAttemptsKey('ABC123', 'station1', 'a'), riddleAttemptsKey('ABC123', 'station1', 'b'));
  assert.notEqual(riddleAttemptsKey('ABC123', 'station1', 'a'), riddleAttemptsKey('ABC123', 'station2', 'a'));
  assert.equal(riddleAttemptsKey(undefined, 'station1', 'a'), undefined);
});

test('nothing stored or junk stored reads as no attempts', () => {
  const storage = memoryStorage();
  assert.equal(readRiddleAttempts(storage, 'missing'), 0);
  storage.setItem('junk', 'abc');
  assert.equal(readRiddleAttempts(storage, 'junk'), 0);
  assert.equal(readRiddleAttempts(undefined, 'junk'), 0);
});

test('three misses end the riddle unless attempts are unlimited', () => {
  assert.equal(outOfRiddleAttempts(2, false), false);
  assert.equal(outOfRiddleAttempts(3, false), true);
  assert.equal(outOfRiddleAttempts(7, true), false);
});
