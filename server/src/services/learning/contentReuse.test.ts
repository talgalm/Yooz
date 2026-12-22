import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { contentSettingsKey, oneAtATime, packageQueueKey, pickPackage, shuffledStations, storedTopicsFor, topicKeysOf, type PackageKey } from './contentReuse';
import { DEFAULT_LEARNING_SETTINGS } from './settings';
import type { RetestStation } from './types';

const day = (n: number) => new Date(Date.UTC(2026, 11, n));
const pack = (name: string, topics: string[], created = day(1)) => ({ name, topicKeys: topicKeysOf(topics), createdAt: created });

test('topic keys ignore case, spacing and order, and drop repeats', () => {
  assert.deepEqual(topicKeysOf(['Fire  Safety', 'ladders', 'fire safety']), ['fire safety', 'ladders']);
  assert.deepEqual(topicKeysOf(['  ']), []);
});

test('a package with exactly the worker topics is taken first, newest first among equals', () => {
  const wanted = topicKeysOf(['גובה', 'חשמל']);
  const candidates = [pack('wider', ['גובה', 'חשמל', 'כיבוי']), pack('old', ['חשמל', 'גובה'], day(1)), pack('new', ['גובה', 'חשמל'], day(3))];
  assert.equal(pickPackage(candidates, wanted)?.name, 'new');
});

test('a package may cover one topic more than the worker missed, never one less', () => {
  const two = topicKeysOf(['גובה', 'חשמל']);
  assert.equal(pickPackage([pack('wider', ['גובה', 'חשמל', 'כיבוי'])], two)?.name, 'wider');
  assert.equal(pickPackage([pack('much wider', ['גובה', 'חשמל', 'כיבוי', 'סולמות'])], two), null);
  assert.equal(pickPackage([pack('narrower', ['גובה'])], two), null);
  assert.equal(pickPackage([pack('other', ['גובה', 'כיבוי'])], two), null);
});

test('a worker who missed one topic only gets a package of exactly that topic', () => {
  const one = topicKeysOf(['גובה']);
  assert.equal(pickPackage([pack('wider', ['גובה', 'חשמל'])], one), null);
  assert.equal(pickPackage([pack('exact', ['גובה'])], one)?.name, 'exact');
  assert.equal(pickPackage([pack('exact', ['גובה'])], []), null);
});

test('the settings key changes only with settings that shape the content', () => {
  const base = { ...DEFAULT_LEARNING_SETTINGS, documentIds: ['a', 'b'] };
  const input = { perStation: 5, withLesson: true };
  const key = contentSettingsKey(base, input);
  assert.equal(contentSettingsKey({ ...base, documentIds: ['b', 'a'] }, input), key);
  assert.equal(contentSettingsKey({ ...base, passMark: 90, sendHour: 7 }, input), key);
  assert.notEqual(contentSettingsKey({ ...base, retestFormat: 'trueFalse' }, input), key);
  assert.notEqual(contentSettingsKey(base, { ...input, perStation: 6 }), key);
  assert.notEqual(contentSettingsKey(base, { ...input, withLesson: false }), key);
  const noMedia = { ...base, lessonMedia: false };
  assert.equal(contentSettingsKey({ ...noMedia, topicMedia: [{ topic: 'x', kind: 'image', url: 'https://a/b.png', caption: '' }] }, input), contentSettingsKey(noMedia, input));
});

test('the queue key tells rounds apart by the package the worker had before', () => {
  const base: PackageKey = { activityId: new Types.ObjectId(), language: 'he', kind: 'remedial', round: 2, afterPackageId: new Types.ObjectId(), settingsKey: 's', topicKeys: ['a'] };
  assert.notEqual(packageQueueKey(base), packageQueueKey({ ...base, afterPackageId: new Types.ObjectId() }));
  assert.equal(packageQueueKey(base), packageQueueKey({ ...base }));
});

test('each worker gets the items in their own order, each item keeps its topic, a riddle stays as is', () => {
  const questions = Array.from({ length: 6 }, (_, i) => ({ text: `q${i}`, topic: `t${i}` }));
  const stations: RetestStation[] = [
    { kind: 'trivia', title: 'א', content: { questions } },
    { kind: 'riddle', title: 'ב', content: { clue: 'c', answer: 'x' } },
  ];
  const draws = [0.9, 0.1, 0.5, 0.3, 0.7];
  let next = 0;
  const result = shuffledStations(stations, () => draws[next++ % draws.length]);
  const shuffled = result[0].content.questions as { text: string; topic: string }[];
  assert.notDeepEqual(shuffled.map((q) => q.text), questions.map((q) => q.text));
  assert.deepEqual([...shuffled.map((q) => q.text)].sort(), questions.map((q) => q.text));
  assert.ok(shuffled.every((q) => q.topic === `t${q.text.slice(1)}`));
  assert.equal(result[1], stations[1]);
  assert.deepEqual(stations[0].content.questions, questions);
});

test('writes for the same key wait for each other, other keys run at once, a failure does not block the next', async () => {
  const queue = oneAtATime();
  const order: string[] = [];
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const first = queue('k', async () => { order.push('first start'); await gate; order.push('first end'); });
  const second = queue('k', async () => { order.push('second'); });
  const other = queue('other', async () => { order.push('other'); });
  await other;
  assert.deepEqual(order, ['first start', 'other']);
  release();
  await Promise.all([first, second]);
  assert.deepEqual(order, ['first start', 'other', 'first end', 'second']);
  await assert.rejects(queue('k', async () => { throw new Error('boom'); }));
  assert.equal(await queue('k', async () => 'after'), 'after');
});

test('a stored topic name is used only for the same question, and the first name stored wins', () => {
  const entries = [
    { key: 'g1:0', text: 'מה גובה המעקה?', topic: 'מעקות' },
    { key: 'g1:0', text: 'מה גובה המעקה?', topic: 'בטיחות בגובה' },
    { key: 'g1:1', text: 'שאלה ישנה', topic: 'ישן' },
  ];
  const answers = [
    { gameId: 'g1', questionIndex: 0, text: ' מה גובה המעקה? ' },
    { gameId: 'g1', questionIndex: 1, text: 'שאלה ששונתה' },
  ];
  assert.deepEqual([...storedTopicsFor(entries, answers)], [['g1:0', 'מעקות']]);
});
