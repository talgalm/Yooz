import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hardAndEasy, initialsOf, percent, scoreTone, shortList, toneOf, weakestTopics, workerStatus } from './knowledgeFormat';

test('levels map to the three knowledge tones', () => {
  assert.equal(toneOf(80), 'strong');
  assert.equal(toneOf(79.9), 'ok');
  assert.equal(toneOf(60), 'ok');
  assert.equal(toneOf(59), 'weak');
});

test('initials come from the first two parts of a name', () => {
  assert.equal(initialsOf('מאיה גולן'), 'מג');
  assert.equal(initialsOf('maya.golan'), 'MG');
  assert.equal(initialsOf('ron'), 'RO');
  assert.equal(initialsOf('  '), '');
});

test('scores read strong, weak or plain, and long lists are cut', () => {
  assert.equal(scoreTone(85), 'strong');
  assert.equal(scoreTone(70), 'plain');
  assert.equal(scoreTone(30), 'weak');
  assert.deepEqual(shortList(['a', 'b', 'c', 'd', 'e'], 3), { shown: ['a', 'b', 'c'], rest: 2 });
  assert.deepEqual(shortList(['a'], 3), { shown: ['a'], rest: 0 });
});

test('percent rounds to a whole number', () => {
  assert.equal(percent(74.4), '74%');
});

test('the hardest and easiest questions never overlap, and thin questions are left out', () => {
  const q = (text: string, percent: number, answered = 10) => ({ text, topic: '', correct: Math.round((percent * answered) / 100), answered, percent });
  const many = [q('a', 90), q('b', 20), q('c', 100), q('d', 50), q('e', 0, 2), q('f', 70)];
  const { hardest, easiest } = hardAndEasy(many, 2, 5);
  assert.deepEqual(hardest.map((x) => x.text), ['b', 'd']);
  assert.deepEqual(easiest.map((x) => x.text), ['c', 'a']);
  const few = hardAndEasy([q('x', 40, 1), q('y', 80, 1), q('z', 60, 1)], 5, 5);
  assert.deepEqual(few.hardest.map((x) => x.text), ['x', 'z']);
  assert.deepEqual(few.easiest.map((x) => x.text), ['y']);
});

test('weak topics are ranked by the share of workers weak in them', () => {
  const topic = (name: string, weak: number, workers: number, average = 80) => ({ topic: name, weakWorkers: [], workers, strong: 0, ok: 0, weak, forgetting: 0, stale: 0, average });
  const ranked = weakestTopics([topic('a', 2, 10), topic('b', 0, 10), topic('c', 5, 10), topic('d', 2, 10, 60)], 5);
  assert.deepEqual(ranked.map((t) => t.topic), ['c', 'd', 'a']);
});

test('workerStatus puts what needs the admin before learning and untested', () => {
  const summary = { level: 70 } as Parameters<typeof workerStatus>[0]['summary'];
  const open = { status: 'lesson_sent', testName: 'x', kind: 'remedial', round: 1 } as const;
  assert.equal(workerStatus({ attention: ['no_response', 'awaiting_approval', 'weak'], open, summary }), 'awaiting_approval');
  assert.equal(workerStatus({ attention: ['failed_again', 'weak'], open: null, summary }), 'failed_again');
  assert.equal(workerStatus({ attention: ['weak'], open, summary }), 'learning');
  assert.equal(workerStatus({ attention: [], open: { ...open, status: 'retest_sent' }, summary }), 'retest_sent');
  assert.equal(workerStatus({ attention: ['weak'], open: null, summary }), null);
  assert.equal(workerStatus({ attention: [], open: null, summary: { ...summary, level: null } }), 'untested');
});
