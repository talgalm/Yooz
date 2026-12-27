import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameStyleOf, triviaModeFor } from './gameStyle';

test('a saved game style wins over the older flags', () => {
  assert.equal(gameStyleOf({ gameStyle: 'neutral', archiveMode: true }), 'neutral');
  assert.equal(gameStyleOf({ gameStyle: 'classic', machineMode: true }), 'classic');
  assert.equal(gameStyleOf({ gameStyle: 'case47', triviaMode: 'classic' }), 'case47');
});

test('games saved before the style field keep their look', () => {
  assert.equal(gameStyleOf({ archiveMode: true }), 'case47');
  assert.equal(gameStyleOf({ machineMode: true }), 'case47');
  assert.equal(gameStyleOf({ triviaMode: 'stage' }), 'neutral');
  assert.equal(gameStyleOf({ triviaMode: 'classic' }), 'classic');
  assert.equal(gameStyleOf({}), 'classic');
  assert.equal(gameStyleOf(undefined), 'classic');
});

test('an unknown saved value falls back to the flags', () => {
  assert.equal(gameStyleOf({ gameStyle: 'retro', archiveMode: true }), 'case47');
  assert.equal(gameStyleOf({ gameStyle: 7 }), 'classic');
});

test('trivia plays on the stage in both new styles', () => {
  assert.equal(triviaModeFor('classic'), 'classic');
  assert.equal(triviaModeFor('neutral'), 'stage');
  assert.equal(triviaModeFor('case47'), 'stage');
});
