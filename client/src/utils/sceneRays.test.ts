import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORDER_SCENE, playSceneOf, PUZZLE_PLAY_SCENE, rayBackground, rayColorOf, RAYS_PLAY_SCENE, TRUE_FALSE_INTRO_SCENE, withBackdrop } from './sceneRays';

test('only a colour background recolours the rays', () => {
  assert.equal(rayColorOf({ background: { kind: 'color', color: '#0f766e' } }), '#0f766e');
  assert.equal(rayColorOf({ background: { kind: 'image', url: '/x.png' } }), null);
  assert.equal(rayColorOf({ background: { kind: 'color', color: 'teal' } }), null);
  assert.equal(rayColorOf(undefined), null);
});

test('the recoloured picture sits over a dark shade of the chosen colour', () => {
  const css = rayBackground(RAYS_PLAY_SCENE, '#0f766e', 'blob:http://localhost/abc');
  assert.ok(css.startsWith('url("blob:http://localhost/abc") center center / cover no-repeat'));
  assert.ok(!css.includes('radial-gradient'));
});

test('until the picture is ready the scene shows the dark shade alone', () => {
  const css = rayBackground(RAYS_PLAY_SCENE, '#0f766e', null);
  assert.ok(!css.includes('url('));
  assert.match(css, /^#[0-9a-f]{6}$/i);
});

test('the true/false intro keeps its top glow in the chosen colour', () => {
  const css = rayBackground(TRUE_FALSE_INTRO_SCENE, '#0f766e', 'blob:x');
  assert.ok(css.includes('#0f766e38'));
  assert.ok(css.indexOf('radial-gradient') < css.indexOf('url('));
});

test('every classic game has its own play scene to recolour', () => {
  assert.equal(playSceneOf('trueFalse'), RAYS_PLAY_SCENE);
  assert.equal(playSceneOf('trivia'), RAYS_PLAY_SCENE);
  assert.equal(playSceneOf('order'), ORDER_SCENE);
  assert.equal(playSceneOf('puzzle'), PUZZLE_PLAY_SCENE);
  assert.equal(playSceneOf('ballGame'), null);
  assert.equal(playSceneOf(undefined), null);
});

test('a backdrop rides on the game style as a css variable', () => {
  const style = { color: 'red' };
  assert.equal(withBackdrop(style, null), style);
  assert.deepEqual(withBackdrop(style, '#123456'), { color: 'red', '--game-backdrop': '#123456' });
});
