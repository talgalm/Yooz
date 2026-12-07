import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialsOf, percent, scoreTone, shortList, toneOf, untestedOf } from './knowledgeFormat';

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

test('percent and untested counts', () => {
  assert.equal(percent(74.4), '74%');
  assert.equal(untestedOf(8, 7), 1);
  assert.equal(untestedOf(3, 5), 0);
});
