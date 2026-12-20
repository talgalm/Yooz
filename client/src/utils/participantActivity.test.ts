import { test } from 'node:test';
import assert from 'node:assert/strict';

class MemoryStorage {
  private items = new Map<string, string>();
  get length() { return this.items.size; }
  key(index: number) { return [...this.items.keys()][index] ?? null; }
  getItem(key: string) { return this.items.get(key) ?? null; }
  setItem(key: string, value: string) { this.items.set(key, value); }
  removeItem(key: string) { this.items.delete(key); }
}

Object.assign(globalThis, { localStorage: new MemoryStorage(), sessionStorage: new MemoryStorage() });

const { rememberLeftActivity, justLeftActivity, forgetLeftActivity } = await import('./participantActivity');

test('leaving an activity is remembered for that activity only', () => {
  assert.equal(justLeftActivity('qwe789'), false);
  rememberLeftActivity(' qwe789 ');
  assert.equal(justLeftActivity('qwe789'), true);
  assert.equal(justLeftActivity('abc123'), false);
});

test('logging in again forgets the exit', () => {
  rememberLeftActivity('qwe789');
  forgetLeftActivity();
  assert.equal(justLeftActivity('qwe789'), false);
});

test('an exit with no code changes nothing', () => {
  rememberLeftActivity(null);
  rememberLeftActivity('  ');
  assert.equal(justLeftActivity(''), false);
});
