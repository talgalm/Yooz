import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CELL_WINDOW, characterWindowAspect, isCellStation } from './cellLook';

const station = (stationType: string, settings?: Record<string, unknown>) => ({ type: 'station', stationType, settings });

test('only a character station with the case 47 look opens the interrogation room', () => {
  assert.equal(isCellStation(station('avatar', { gameStyle: 'case47' })), true);
  assert.equal(isCellStation(station('avatar', { gameStyle: 'classic' })), false);
  assert.equal(isCellStation(station('avatar', {})), false);
  assert.equal(isCellStation(station('avatar')), false);
  assert.equal(isCellStation(station('avatarQuiz', { gameStyle: 'case47' })), false);
  assert.equal(isCellStation({ type: 'game', settings: { gameStyle: 'case47' } }), false);
});

test('the picture is cropped to the window of the chosen look', () => {
  assert.equal(characterWindowAspect({ gameStyle: 'case47' }), CELL_WINDOW);
  assert.equal(characterWindowAspect({}), 1);
});
