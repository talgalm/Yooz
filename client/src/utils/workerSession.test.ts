import { test } from 'node:test';
import assert from 'node:assert/strict';

class MemoryStorage {
  private items = new Map<string, string>();
  get length() { return this.items.size; }
  key(index: number) { return [...this.items.keys()][index] ?? null; }
  getItem(key: string) { return this.items.get(key) ?? null; }
  setItem(key: string, value: string) { this.items.set(key, value); }
  removeItem(key: string) { this.items.delete(key); }
  clear() { this.items.clear(); }
}

const local = new MemoryStorage();
const session = new MemoryStorage();
Object.assign(globalThis, { localStorage: local, sessionStorage: session });

const {
  belongsToAnotherWorker, forgetWorkerSession, isWorkerActivity, markWorkerActivity, saveWorkerToken, workerAreaPath, workerLoginPath, workerReturnPath, workerToken,
} = await import('./workerSession');

const jwt = (payload: Record<string, unknown>) => `x.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.y`;
const workerA = jwt({ realm: 'worker', employeeId: 'emp-a', organizationId: 'org' });
const workerB = jwt({ realm: 'worker', employeeId: 'emp-b', organizationId: 'org' });
const gameOfA = jwt({ activityCode: 'abc123', reportId: 'report-a' });

function startGame(worker: string | null, game: string, home?: string) {
  local.clear();
  session.clear();
  if (worker) saveWorkerToken(worker);
  local.setItem('yooz_token', game);
  markWorkerActivity('ABC123', home);
}

test('a game started by one worker is not resumed for another worker on the same phone', () => {
  startGame(workerA, gameOfA);
  assert.equal(belongsToAnotherWorker(gameOfA), false);
  saveWorkerToken(workerB);
  assert.equal(belongsToAnotherWorker(gameOfA), true);
  local.removeItem('yooz_worker_token');
  assert.equal(belongsToAnotherWorker(gameOfA), true);
});

test('a game nobody marked, or a newer game, is left alone', () => {
  startGame(workerA, gameOfA);
  saveWorkerToken(workerB);
  assert.equal(belongsToAnotherWorker(jwt({ activityCode: 'abc123', reportId: 'report-b' })), false);
  startGame(null, gameOfA, '/learn/tok123');
  assert.equal(belongsToAnotherWorker(gameOfA), false);
});

test('signing out clears the worker and every saved game state', () => {
  startGame(workerA, gameOfA);
  local.setItem('yooz_session_abc123_s1', '{}');
  local.setItem('yooz_start_abc123_t', '1');
  session.setItem('yooz_game_progress_g1', '{}');
  session.setItem('yooz_session_abc123_s1', '{}');
  local.setItem('yooz_last_user_id', 'a@x.com');
  local.setItem('yooz_participant_lang', 'en');
  forgetWorkerSession();
  assert.equal(workerToken(), null);
  assert.equal(isWorkerActivity('abc123'), false);
  for (const key of ['yooz_session_abc123_s1', 'yooz_start_abc123_t', 'yooz_last_user_id', 'yooz_worker_session']) assert.equal(local.getItem(key), null, key);
  assert.equal(session.length, 0);
  assert.equal(local.getItem('yooz_participant_lang'), 'en');
});

test('a worker from a personal link goes back to that link, not to a login they cannot use', () => {
  startGame(null, gameOfA, '/learn/tok123');
  assert.equal(isWorkerActivity('abc123'), true);
  assert.equal(workerAreaPath(), '/learn/tok123');
  startGame(workerA, gameOfA);
  assert.equal(isWorkerActivity('abc123'), true);
  assert.equal(workerAreaPath(), '/my');
  startGame(null, gameOfA);
  assert.equal(isWorkerActivity('abc123'), false);
});

test('the login keeps where the worker was going, and only inside the worker area', () => {
  assert.equal(workerLoginPath('/my/lesson/abc'), '/my/login?next=%2Fmy%2Flesson%2Fabc');
  assert.equal(workerLoginPath('/my'), '/my/login');
  assert.equal(workerLoginPath('/admin'), '/my/login');
  assert.equal(workerReturnPath('/my/result/abc'), '/my/result/abc');
  assert.equal(workerReturnPath('//evil.com'), '/my');
  assert.equal(workerReturnPath('/my/../admin'), '/my');
  assert.equal(workerReturnPath(null), '/my');
});
